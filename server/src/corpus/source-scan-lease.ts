import { randomUUID } from 'node:crypto';
import { Prisma } from '../generated/prisma/client';
import type { PrismaService } from '../prisma/prisma.service';

export const SCAN_LEASE_MS = 60000;
export const SCAN_RENEW_MS = 15000;
export type ScanRequest = {
  runId: string;
  sourceId: string;
  workspaceId: string;
  requestedById: number;
};
export type ScanLease = ScanRequest & { leaseToken: string; attempt: number };
export class ScanLeaseLost extends Error {}
type Tx = Prisma.TransactionClient;
export interface SourceIngestCommit {
  lock(tx: Tx): Promise<void>;
  link(tx: Tx, documentId: string): Promise<void>;
}

// A queued run already owns the unique source slot. Delivery can race between
// the request process and recovery. Only the conditional update starts work.
export async function claimScan(
  db: PrismaService,
  request: ScanRequest,
): Promise<ScanLease | null> {
  const leaseToken = randomUUID();
  const rows = await db.$queryRaw<Array<{ attempt: number }>>(Prisma.sql`
    UPDATE "SourceScanRun" AS r
       SET "leaseToken"=${leaseToken}, "attempt"="attempt"+1,
           "leaseExpiresAt"=clock_timestamp()+${SCAN_LEASE_MS}::int*interval '1 millisecond',
           "status"='RUNNING',"startedAt"=clock_timestamp(),"completedAt"=NULL
     WHERE r.id=${request.runId} AND r."sourceId"=${request.sourceId} AND r."activeLockSourceId"=r."sourceId"
       AND r."requestedById"=${request.requestedById}
       AND EXISTS(SELECT 1 FROM "DocumentSource" d WHERE d.id=r."sourceId" AND d."workspaceId"=${request.workspaceId})
       AND (r.status='QUEUED' OR (r.status='RUNNING' AND r."leaseExpiresAt"<=clock_timestamp()))
     RETURNING r.attempt
  `);
  return rows[0] ? { ...request, leaseToken, attempt: rows[0].attempt } : null;
}

export function recoverableScans(db: PrismaService) {
  return db.$queryRaw<ScanRequest[]>(Prisma.sql`
    SELECT r.id AS "runId",r."sourceId",d."workspaceId",r."requestedById"
    FROM "SourceScanRun" r JOIN "DocumentSource" d ON d.id=r."sourceId"
    WHERE r."activeLockSourceId"=r."sourceId" AND r."requestedById" IS NOT NULL
      AND (r.status='QUEUED' OR (r.status='RUNNING' AND r."leaseExpiresAt"<=clock_timestamp()))
    ORDER BY r."createdAt",r.id LIMIT 8
  `);
}
function ownership(lease: ScanLease) {
  return Prisma.sql`r.id=${lease.runId} AND r."activeLockSourceId"=${lease.sourceId}
    AND r."leaseToken"=${lease.leaseToken} AND r."attempt"=${lease.attempt}
    AND r.status='RUNNING' AND r."leaseExpiresAt">clock_timestamp()`;
}
export async function renewScan(db: PrismaService, lease: ScanLease) {
  const count = await db.$executeRaw(Prisma.sql`
    UPDATE "SourceScanRun" AS r SET "leaseExpiresAt"=clock_timestamp()+${SCAN_LEASE_MS}::int*interval '1 millisecond'
    WHERE ${ownership(lease)}
  `);
  return count === 1;
}

// Hold the same row as claim/renew/cancel for the entire SQL mutation.
// No network filesystem I/O or OCR is done while holding this lock.
export async function lockScan(tx: Tx, lease: ScanLease, cleanup = false) {
  const rows = await tx.$queryRaw<Array<{ authorized: boolean }>>(Prisma.sql`
    SELECT EXISTS(
      SELECT 1 FROM "DocumentSource" d JOIN "DocumentWorkspace" w ON w.id=d."workspaceId"
        JOIN "WorkspaceMembership" m ON m."workspaceId"=w.id
        JOIN "Usuario" u ON u.id=m."userId"
      WHERE d.id=r."sourceId" AND w.id=${lease.workspaceId} AND d.enabled AND w.active
        AND m.active AND m.role='ADMIN' AND m."userId"=r."requestedById" AND u.activo
    ) AS authorized FROM "SourceScanRun" r WHERE ${ownership(lease)} FOR UPDATE OF r
  `);
  if (!rows[0]) throw new ScanLeaseLost();
  if (!cleanup && !rows[0].authorized)
    throw new Error('SOURCE_AUTHORIZATION_CHANGED');
}
export async function scanWrite<T>(
  db: PrismaService,
  lease: ScanLease,
  action: (tx: Tx) => Promise<T>,
  cleanup = false,
) {
  return db.$transaction(async (tx) => {
    await lockScan(tx, lease, cleanup);
    return action(tx);
  });
}
