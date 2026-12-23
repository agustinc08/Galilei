import { Prisma } from '../generated/prisma/client';

export const OCR_LEASE_DURATION_MS = 120_000;
export const OCR_HEARTBEAT_INTERVAL_MS = OCR_LEASE_DURATION_MS / 3;

type OcrAttempt = { id: string; startedAt: Date | null; attemptCount: number };
type OcrQueue = 'corpus' | 'workspace';

const tables = {
  corpus: Prisma.sql`"CorpusOcrJob"`,
  workspace: Prisma.sql`"WorkspaceOcrJob"`,
};

export function ownedOcrAttempt(job: OcrAttempt) {
  return {
    id: job.id,
    status: 'RUNNING' as const,
    startedAt: job.startedAt,
    attemptCount: job.attemptCount,
  };
}

function liveAttempt(job: OcrAttempt) {
  return Prisma.sql`"id" = ${job.id}
     AND "status" = 'RUNNING'
     AND "startedAt" = ${job.startedAt}
     AND "attemptCount" = ${job.attemptCount}
     AND "leaseExpiresAt" > clock_timestamp()`;
}

export async function renewOcrLease(
  client: Prisma.TransactionClient,
  queue: OcrQueue,
  job: OcrAttempt,
) {
  return client.$executeRaw(Prisma.sql`
    WITH attempt AS MATERIALIZED (
      SELECT "id", "leaseExpiresAt" FROM ${tables[queue]}
       WHERE ${liveAttempt(job)}
       FOR UPDATE SKIP LOCKED
    )
    UPDATE ${tables[queue]} AS job
       SET "leaseExpiresAt" = clock_timestamp() + ${OCR_LEASE_DURATION_MS}::integer * INTERVAL '1 millisecond',
           "updatedAt" = clock_timestamp()
      FROM attempt
     WHERE job."id" = attempt."id" AND attempt."leaseExpiresAt" > clock_timestamp()
  `);
}

export async function ocrDatabaseNow(client: Prisma.TransactionClient) {
  const [result] = await client.$queryRaw<[{ now: Date }]>`
    SELECT clock_timestamp() AS "now"
  `;
  return result.now;
}

/** Take the right to finish an attempt before applying its durable side effects. */
export async function lockLiveOcrAttempt(
  transaction: Prisma.TransactionClient,
  queue: OcrQueue,
  job: OcrAttempt,
) {
  // Recheck with the database clock after acquiring the row lock. The
  // acquisition itself may have waited for a concurrent queue operation.
  const locked = await transaction.$queryRaw<Array<{ current: boolean }>>(
    Prisma.sql`
      WITH attempt AS MATERIALIZED (
        SELECT "leaseExpiresAt" FROM ${tables[queue]}
         WHERE ${liveAttempt(job)}
         FOR UPDATE
      )
      SELECT "leaseExpiresAt" > clock_timestamp() AS "current" FROM attempt
    `,
  );
  return locked[0]?.current === true;
}
