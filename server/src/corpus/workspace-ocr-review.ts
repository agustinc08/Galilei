import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { IsInt, IsString, MaxLength, Min } from 'class-validator';
import { createHash } from 'node:crypto';
import { Prisma, WorkspaceRole } from '../generated/prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import { needsOcrComparison } from './ocr-layout';
import { canReadWorkspaceDocument } from './workspace-document-acl';

export class ApproveWorkspaceOcrDto {
  @IsString() @MaxLength(128) pageId!: string;
  @IsInt() @Min(1) pageNumber!: number;
  @IsInt() @Min(0) revision!: number;
  @IsString() @MaxLength(50000) text!: string;
}
const digest = (value: string) =>
  createHash('sha256').update(value).digest('hex');
const stale = () =>
  new ConflictException(
    'Cambió la página o su revisión. Volvé a abrir el documento para cotejar los cambios.',
  );
export function canReviewWorkspaceOcr(role: WorkspaceRole) {
  return role === WorkspaceRole.ADMIN || role === WorkspaceRole.EDITOR;
}

/** Only release page numbers to the browser. Provenance may contain host paths. */
export function workspaceReviewPages(
  pages: { pageNumber: number; confidence: number | null; revision: number }[],
  provenance?: Prisma.JsonValue,
) {
  const warnings =
    provenance && typeof provenance === 'object' && !Array.isArray(provenance)
      ? provenance.warnings
      : null;
  const flags = new Set(Array.isArray(warnings) ? warnings : []);
  return pages
    .filter(
      (page) =>
        page.revision === 0 &&
        (needsOcrComparison(page.confidence) ||
          flags.has('OCR_REVIEW_PAGE:' + page.pageNumber)),
    )
    .map((page) => page.pageNumber)
    .sort((a, b) => a - b);
}

export async function approveWorkspaceOcr(
  prisma: PrismaService,
  workspaceId: string,
  documentId: string,
  userId: number,
  input: ApproveWorkspaceOcrDto,
) {
  const text = input.text.replace(/\r\n?/gu, '\n').trim();
  if (!text || text.includes('\0'))
    throw new BadRequestException('Ingresá una transcripción válida.');
  try {
    return await prisma.$transaction(
      async (tx) => {
        const active = await tx.workspaceMembership.findFirst({
          where: {
            workspaceId,
            userId,
            active: true,
            workspace: { active: true },
          },
          select: { role: true },
        });
        if (
          !active ||
          !(await canReadWorkspaceDocument(tx, documentId, {
            kind: 'WORKSPACE',
            workspaceId,
            userId,
          }))
        )
          throw new NotFoundException('Documento no encontrado.');
        if (!canReviewWorkspaceOcr(active.role))
          throw new ForbiddenException(
            'La revisión requiere edición en esta dependencia.',
          );
        const page = await tx.workspaceOcrPage.findFirst({
          where: {
            id: input.pageId,
            workspaceId,
            documentId,
            pageNumber: input.pageNumber,
            job: { status: 'COMPLETE' },
          },
          select: {
            id: true,
            revision: true,
            text: true,
            fileSha256: true,
            fileId: true,
            extractionId: true,
            document: {
              select: {
                latestExtractionId: true,
                documentScope: true,
                files: {
                  orderBy: { version: 'desc' },
                  take: 1,
                  select: { id: true, sha256: true },
                },
              },
            },
          },
        });
        if (
          !page ||
          page.revision !== input.revision ||
          page.document.latestExtractionId !== page.extractionId ||
          page.document.documentScope !== 'PRIVATE_WORKSPACE' ||
          page.document.files[0]?.id !== page.fileId ||
          page.document.files[0].sha256 !== page.fileSha256
        )
          throw stale();
        const reviewedAt = new Date();
        const changed = await tx.workspaceOcrPage.updateMany({
          where: { id: page.id, revision: page.revision },
          data: {
            text,
            revision: { increment: 1 },
            reviewedAt,
            reviewedById: userId,
            ...(page.revision === 0 ? { machineText: page.text } : {}),
          },
        });
        if (changed.count !== 1) throw stale();
        const revision = page.revision + 1;
        await tx.searchIndexOutbox.create({
          data: { documentKey: 'CORPUS:' + documentId, operation: 'UPSERT' },
        });
        await tx.accionLog.create({
          data: {
            usuarioId: userId,
            entidad: 'WorkspaceOcrPage',
            accion: 'WORKSPACE_OCR_APPROVE',
            descripcion:
              'Aprobó la transcripción de una página del espacio documental.',
            datosAntes: {
              revision: page.revision,
              checksum: digest(page.text),
            },
            datosDespues: {
              workspaceId,
              documentId,
              pageNumber: input.pageNumber,
              revision,
              checksum: digest(text),
              source: page.fileSha256,
            },
          },
        });
        return {
          pageId: page.id,
          pageNumber: input.pageNumber,
          revision,
          reviewedAt,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2034'
    )
      throw stale();
    throw error;
  }
}
