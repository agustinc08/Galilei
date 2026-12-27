import type { Prisma } from '../generated/prisma/client';
import {
  LocalDocumentProcessingError,
  type OcrPageResult,
} from './document-local-processors';

export function parsePageNumbers(value: Prisma.JsonValue) {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is number =>
        typeof item === 'number' && Number.isInteger(item) && item > 0,
    )
    .sort((left, right) => left - right);
}

export function verifiedOcrPages(requested: number[], pages: OcrPageResult[]) {
  const byPage = new Map(pages.map((page) => [page.pageNumber, page]));
  if (
    !requested.length ||
    new Set(requested).size !== requested.length ||
    byPage.size !== pages.length ||
    pages.length !== requested.length ||
    requested.some((number) => !byPage.has(number))
  )
    throw new LocalDocumentProcessingError('FILE_INVALID');
  return byPage;
}
