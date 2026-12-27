import type { Prisma } from '../generated/prisma/client';

const sources = [
  'JURISPRUDENCIA_LOCAL_PDF',
  'DIGESTO_LOCAL',
  'INSTITUTIONAL_UPLOAD',
];

export const curationIngestion = {
  sourceSystem: { is: { code: { in: sources } } },
} satisfies Prisma.CorpusIngestionRecordWhereInput;

export const institutionalCuration = {
  documentScope: 'GENERAL',
  ingestions: { some: curationIngestion },
} satisfies Prisma.CorpusDocumentWhereInput;
