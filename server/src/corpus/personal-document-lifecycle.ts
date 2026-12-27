import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { IsIn, IsString, MaxLength, ValidateIf } from 'class-validator';
import path from 'node:path';
import type { Prisma } from '../generated/prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import {
  canReadWorkspaceDocument,
  readableFolderIds,
} from './workspace-document-acl';

type Tx = Prisma.TransactionClient;
const actions = ['RENAME', 'COPY', 'MOVE', 'ARCHIVE', 'RESTORE'] as const;
export class PersonalDocumentChangeDto {
  @IsIn(actions) action!: (typeof actions)[number];
  @IsString() @MaxLength(32) expectedVersion!: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MaxLength(510)
  filename?: string;
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsString()
  @MaxLength(64)
  folderId?: string | null;
}

const notFound = () => new NotFoundException('Documento no encontrado.');
const conflict = () =>
  new ConflictException(
    'El documento cambió. Actualizá la lista e intentá nuevamente.',
  );

export function personalFilename(raw: string, original: string) {
  const name = raw.normalize('NFC').trim();
  const extension = path.extname(original);
  if (
    !extension ||
    path.extname(name).toLowerCase() !== extension.toLowerCase()
  )
    throw new BadRequestException(
      'Conservá la extensión original del archivo.',
    );
  const stem = name.slice(0, -extension.length).trim();
  if (
    !stem ||
    stem.endsWith('.') ||
    Array.from(stem + extension).length > 255 ||
    /[<>:"/\\|?*\u202a-\u202e\u2066-\u2069]/u.test(name) ||
    Array.from(name).some(
      (c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127,
    )
  )
    throw new BadRequestException(
      'Usá un nombre válido de hasta 255 caracteres, sin rutas.',
    );
  return { filename: stem + extension, title: stem };
}

export async function personalArchives(
  db: PrismaService,
  ownerUserId: number,
  page: number,
) {
  const where = { ownerUserId };
  const [rows, total] = await db.$transaction([
    db.personalDocumentArchive.findMany({
      where,
      orderBy: [{ archivedAt: 'desc' }, { documentId: 'asc' }],
      take: 25,
      skip: (page - 1) * 25,
      select: {
        documentId: true,
        folderId: true,
        archivedAt: true,
        document: {
          select: {
            updatedAt: true,
            files: {
              take: 1,
              orderBy: { version: 'desc' },
              select: { originalFilename: true },
            },
          },
        },
      },
    }),
    db.personalDocumentArchive.count({ where }),
  ]);
  return {
    total,
    page,
    items: rows.map(({ documentId, folderId, archivedAt, document }) => ({
      documentId,
      folderId,
      archivedAt,
      version: document.updatedAt.toISOString(),
      filename: document.files[0]?.originalFilename,
    })),
  };
}

async function copyPersonal(
  tx: Tx,
  id: string,
  ownerUserId: number,
  folderId: string | null,
  title: string,
  filename: string,
) {
  const original = await tx.corpusDocument.findUniqueOrThrow({
    where: { id },
    select: {
      status: true,
      searchText: true,
      files: { take: 1, orderBy: { version: 'desc' } },
      latestExtraction: {
        select: {
          id: true,
          fileId: true,
          extractor: true,
          extractorVersion: true,
          status: true,
          text: true,
        },
      },
    },
  });
  const file = original.files[0],
    extraction = original.latestExtraction;
  if (
    !file ||
    !extraction ||
    extraction.fileId !== file.id ||
    file.sizeBytes > 20n * 1024n * 1024n ||
    ['OCR_PROCESSING', 'INDEX_PENDING'].includes(original.status)
  )
    throw new ConflictException(
      'El archivo todavía no está disponible para copiar.',
    );
  const copy = await tx.corpusDocument.create({
    data: {
      title,
      documentScope: 'PRIVATE_WORKSPACE',
      documentType: 'PRIVATE_DOCUMENT',
      visibility: 'RESTRICTED',
      status: original.status,
      searchText: original.searchText,
      workspaceDocuments: {
        create: { ownerUserId, uploadedById: ownerUserId, folderId },
      },
      files: {
        create: {
          storageProvider: file.storageProvider,
          storageKey: file.storageKey,
          sha256: file.sha256,
          originalFilename: filename,
          sizeBytes: file.sizeBytes,
          mimeType: file.mimeType,
          pageCount: file.pageCount,
        },
      },
    },
    select: { id: true, files: { select: { id: true } } },
  });
  const clone = await tx.corpusExtraction.create({
    data: {
      documentId: copy.id,
      fileId: copy.files[0].id,
      extractor: extraction.extractor,
      extractorVersion: extraction.extractorVersion,
      status: extraction.status,
      text: extraction.text,
      provenance: { source: 'PERSONAL_COPY', sha256: file.sha256 },
    },
    select: { id: true },
  });
  // Copy only this private extraction. No ACL grants, institutional links,
  // unapproved OCR drafts, workspace overlays or secondary storage writes.
  await tx.$executeRaw`
    INSERT INTO "CorpusDocumentPage" (id,"extractionId","pageNumber","text","textKind","processingStatus","ocrConfidence")
    SELECT gen_random_uuid()::text,${clone.id},"pageNumber","text","textKind","processingStatus","ocrConfidence"
      FROM "CorpusDocumentPage" WHERE "extractionId"=${extraction.id}`;
  await tx.corpusDocument.update({
    where: { id: copy.id },
    data: { latestExtractionId: clone.id },
  });
  return copy.id;
}

export async function changePersonalDocument(
  db: PrismaService,
  ownerUserId: number,
  id: string,
  input: PersonalDocumentChangeDto,
) {
  const { action } = input;
  if (
    !actions.includes(action) ||
    (['ARCHIVE', 'MOVE'].includes(action) && input.filename !== undefined) ||
    (['RENAME', 'ARCHIVE'].includes(action) && input.folderId !== undefined) ||
    (action === 'RENAME' && !input.filename) ||
    (['MOVE', 'COPY'].includes(action) && input.folderId === undefined)
  )
    throw new BadRequestException('Verificá la operación y su destino.');
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Usuario" WHERE id=${ownerUserId} FOR UPDATE`;
    const archived =
      action === 'RESTORE'
        ? await tx.personalDocumentArchive.findFirst({
            where: { ownerUserId, documentId: id },
          })
        : null;
    const active =
      action === 'RESTORE'
        ? null
        : await tx.workspaceDocument.findFirst({
            where: { ownerUserId, workspaceId: null, documentId: id },
            select: { id: true, folderId: true, uploadedById: true },
          });
    if (!active && !archived) throw notFound();
    if (
      active &&
      !(await canReadWorkspaceDocument(tx, id, {
        kind: 'PERSONAL',
        userId: ownerUserId,
      }))
    )
      throw notFound();
    const source = await tx.corpusDocument.findFirst({
      where: {
        id,
        documentScope: 'PRIVATE_WORKSPACE',
        visibility: 'RESTRICTED',
        sourceFiles: { none: {} },
        links: { none: {} },
        ...(active
          ? {
              workspaceDocuments: { every: { ownerUserId, workspaceId: null } },
            }
          : { workspaceDocuments: { none: {} } }),
      },
      select: {
        updatedAt: true,
        files: {
          take: 1,
          orderBy: { version: 'desc' },
          select: { id: true, originalFilename: true },
        },
        _count: { select: { workspaceDocuments: true } },
      },
    });
    const file = source?.files[0];
    if (
      !source ||
      !file ||
      source._count.workspaceDocuments !== (active ? 1 : 0)
    )
      throw notFound();
    if (source.updatedAt.toISOString() !== input.expectedVersion)
      throw conflict();
    const prior = active ?? archived!;
    const folderId =
      input.folderId === undefined ? prior.folderId : input.folderId;
    if (
      action !== 'ARCHIVE' &&
      folderId !== null &&
      !(
        await readableFolderIds(tx, { kind: 'PERSONAL', userId: ownerUserId })
      ).includes(folderId)
    )
      throw new NotFoundException('Carpeta no encontrada.');
    const { filename, title } =
      input.filename !== undefined
        ? personalFilename(input.filename, file.originalFilename)
        : { filename: file.originalFilename, title: '' };
    if (action !== 'ARCHIVE') {
      const conflicts = await tx.$queryRaw<{ id: string }[]>`
        SELECT wd.id FROM "WorkspaceDocument" wd
        JOIN LATERAL (SELECT "originalFilename" FROM "CorpusDocumentFile" f WHERE f."documentId"=wd."documentId"
          ORDER BY version DESC LIMIT 1) latest ON true
        WHERE wd."ownerUserId"=${ownerUserId} AND wd."workspaceId" IS NULL
          AND wd."folderId" IS NOT DISTINCT FROM ${folderId}::text
          AND (${action === 'COPY'} OR wd."documentId"<>${id})
          AND lower(normalize(latest."originalFilename",NFC))=lower(normalize(${filename}::text,NFC)) LIMIT 1`;
      if (conflicts.length)
        throw new ConflictException(
          'Ya existe un documento con ese nombre en la carpeta. Elegí otro nombre o destino.',
        );
    }

    let documentId = id;
    if (action === 'COPY') {
      documentId = await copyPersonal(
        tx,
        id,
        ownerUserId,
        folderId,
        title || path.parse(filename).name,
        filename,
      );
    } else {
      const touched = await tx.corpusDocument.updateMany({
        where: { id, updatedAt: source.updatedAt },
        data: {
          updatedAt: new Date(
            Math.max(Date.now(), source.updatedAt.getTime() + 1),
          ),
          ...(title ? { title } : {}),
        },
      });
      if (touched.count !== 1) throw conflict();
      if (filename !== file.originalFilename)
        await tx.corpusDocumentFile.update({
          where: { id: file.id },
          data: { originalFilename: filename },
        });
      if (archived) {
        await tx.personalDocumentArchive.delete({ where: { documentId: id } });
        await tx.workspaceDocument.create({
          data: {
            ownerUserId,
            documentId: id,
            folderId,
            uploadedById: archived.uploadedById,
          },
        });
      } else if (active) {
        const where = { id: active.id, ownerUserId, workspaceId: null };
        if (action === 'ARCHIVE') {
          await tx.personalDocumentArchive.create({
            data: {
              ownerUserId,
              documentId: id,
              folderId,
              uploadedById: active.uploadedById,
            },
          });
          if ((await tx.workspaceDocument.deleteMany({ where })).count !== 1)
            throw conflict();
        } else if (
          (await tx.workspaceDocument.updateMany({ where, data: { folderId } }))
            .count !== 1
        )
          throw conflict();
      }
    }
    await tx.accionLog.create({
      data: {
        usuarioId: ownerUserId,
        entidad: 'PersonalDocument',
        accion: 'PERSONAL_DOCUMENT_' + action,
        datosAntes: { documentId: id, folderId: prior.folderId },
        datosDespues: { documentId, folderId, physicalBlobsDeleted: false },
      },
    });
    return { documentId, folderId, filename, action };
  });
}
