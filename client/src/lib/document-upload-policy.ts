const mib = 1024 * 1024;

export type DocumentUploadPolicy = {
  concurrency: number;
  maxBatchBytes: number;
  maxFileBytes: number;
};

export function normalizeDocumentUploadPolicy(value: unknown): DocumentUploadPolicy {
  const policy = value as Partial<DocumentUploadPolicy> | null;
  const clamp = (setting: number | undefined, fallback: number, maximum: number) =>
    typeof setting === "number" && Number.isSafeInteger(setting) && setting > 0
      ? Math.min(maximum, setting)
      : fallback;
  return {
    concurrency: clamp(policy?.concurrency, 1, 4),
    maxBatchBytes: clamp(policy?.maxBatchBytes, 20 * mib, 100 * mib),
    maxFileBytes: clamp(policy?.maxFileBytes, 20 * mib, 20 * mib),
  };
}

export function documentUploadRetryDelay(status: number, retryAfter?: string, now = Date.now()) {
  if (status !== 429 && status !== 503) return null;
  // Retry only when the server explicitly rejected the request before processing.
  if (!retryAfter) return null;
  const delay = /^\d+$/u.test(retryAfter) ? Number(retryAfter) * 1000 : Date.parse(retryAfter) - now;
  if (!Number.isFinite(delay) || delay > 65_000) return null;
  return Math.max(250, delay);
}

export async function waitForDocumentUploadRetry(delay: number, cancelled: () => boolean) {
  const end = Date.now() + delay;
  while (!cancelled() && Date.now() < end) {
    await new Promise((resolve) => setTimeout(resolve, Math.min(250, Math.max(1, end - Date.now()))));
  }
  return !cancelled();
}
