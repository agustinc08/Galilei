import type { Prisma } from '../generated/prisma/client';
import type { StoredDocument } from './document-storage.adapter';
import type { ExtractionResult } from './document-text-extractor';

// Caller holds the upload lock and, for mutable sources, the scan and
// document-link locks. Publish the file and extraction in that transaction.
export async function persistWorkspaceVersion(
  tx: Prisma.TransactionClient,
  {
    name,
    stored,
    extraction,
    replaceDocumentId,
    scanned,
  }: {
    name: string;
    stored: StoredDocument;
    extraction: ExtractionResult;
    replaceDocumentId?: string;
    scanned: boolean;
  },
) {
  const documentData = {
    documentType: 'PRIVATE_DOCUMENT',
    title: name.replace(/\.(?:pdf|txt|rtf|docx?|odt)$/iu, ''),
    jurisdiction: 'CIVIL',
    visibility: 'RESTRICTED',
    documentScope: 'PRIVATE_WORKSPACE' as const,
    status:
      extraction.status === 'OCR_REQUIRED'
        ? ('OCR_REQUIRED' as const)
        : ('INDEXED' as const),
    searchText: extraction.text,
  } satisfies Prisma.CorpusDocumentUncheckedCreateInput;
  // Split legacy references lazily if paths that once shared a document
  // diverge. The new reference must stay in the same ACL folder.
  const updateId =
    replaceDocumentId &&
    scanned &&
    (await tx.sourceFile.count({
      where: { documentId: replaceDocumentId },
    })) > 1
      ? undefined
      : replaceDocumentId;
  const doc = updateId
    ? await tx.corpusDocument.update({
        where: { id: updateId },
        data: documentData,
        select: { id: true, title: true },
      })
    : await tx.corpusDocument.create({
        data: documentData,
        select: { id: true, title: true },
      });
  const priorFile = updateId
    ? await tx.corpusDocumentFile.findUnique({
        select: { id: true },
        where: {
          documentId_sha256: { documentId: doc.id, sha256: stored.sha256 },
        },
      })
    : null;
  const currentVersion = updateId
    ? await tx.corpusDocumentFile.aggregate({
        where: { documentId: doc.id },
        _max: { version: true },
      })
    : null;
  const version = (currentVersion?._max.version ?? 0) + 1;
  const storedFile = priorFile
    ? await tx.corpusDocumentFile.update({
        select: { id: true },
        where: { id: priorFile.id },
        data: {
          // A → B → A reuses A's immutable bytes and promotes that file.
          version,
          storageKey: stored.storageKey,
          originalFilename: name,
          pageCount: extraction.pages.length,
        },
      })
    : await tx.corpusDocumentFile.create({
        select: { id: true },
        data: {
          documentId: doc.id,
          storageKey: stored.storageKey,
          sha256: stored.sha256,
          sizeBytes: BigInt(stored.sizeBytes),
          originalFilename: name,
          mimeType: extraction.mimeDetected,
          pageCount: extraction.pages.length,
          version,
        },
      });
  const required = new Set(extraction.ocrRequiredPages);
  const extracted = await tx.corpusExtraction.create({
    select: { id: true },
    data: {
      documentId: doc.id,
      fileId: storedFile.id,
      extractor: extraction.extractor,
      extractorVersion: extraction.extractorVersion,
      status: extraction.status,
      text: extraction.text,
      ...(extraction.provenance
        ? {
            provenance: extraction.provenance as Prisma.InputJsonValue,
          }
        : {}),
      pages: {
        create: extraction.pages.map((page) => ({
          ...page,
          textKind: 'NATIVE',
          processingStatus:
            extraction.formatDetected === 'PDF' && required.has(page.pageNumber)
              ? 'OCR_REQUIRED'
              : 'TEXT_NATIVE',
        })),
      },
    },
  });

  return { doc, storedFile, extracted, updateId };
}
