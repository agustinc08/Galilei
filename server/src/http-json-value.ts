// Express JSON responses include nested Prisma records and audit snapshots.
// Keep the file locator on the server. Streams do not go through JSON.
const internalKeys = new Set([
  'rutaArchivo',
  'legacyPath',
  'absolutePath',
  'storageKey',
  'passwordHash',
]);

export function httpJsonValue(key: string, value: unknown): unknown {
  return internalKeys.has(key) ? undefined : value;
}
