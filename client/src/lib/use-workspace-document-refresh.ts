import { useEffect, useEffectEvent } from "react";
import { api, ApiError } from "./api";

export function lostDocumentAccess(cause: unknown) {
  return cause instanceof ApiError && [401, 403, 404].includes(cause.status);
}

// Refresh the visible selection on focus and while OCR runs. A denial ends
// polling. Hidden tabs resume with a fresh check instead of a stale timer.
export function useWorkspaceDocumentRefresh<T>({
  workspaceId, documentId, page, ocrState, onRefresh, onUnavailable,
}: {
  workspaceId: string | undefined;
  documentId: string | undefined;
  page: number;
  ocrState: string | undefined;
  onRefresh: (next: T) => void;
  onUnavailable: (cause: unknown) => void;
}) {
  const receive = useEffectEvent(onRefresh);
  const unavailable = useEffectEvent(onUnavailable);
  useEffect(() => {
    if (!workspaceId || !documentId) return;
    const activeOcr = ocrState === "PENDING" || ocrState === "PROCESSING";
    const interval = activeOcr ? 1500 : 15000;
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let inFlight = false;
    let failures = 0;
    const refresh = async () => {
      if (signal.aborted || inFlight || document.hidden) return;
      clearTimeout(timer);
      inFlight = true;
      try {
        const next = await api.get<T>(
          `/workspaces/${workspaceId}/documents/${documentId}`,
          { query: { pageNumber: page }, signal, cache: "no-store" },
        );
        if (signal.aborted) return;
        failures = 0;
        receive(next);
      } catch (cause) {
        if (signal.aborted) return;
        failures += 1;
        if (lostDocumentAccess(cause) || failures >= 3) {
          controller.abort();
          unavailable(cause);
          return;
        }
      } finally {
        inFlight = false;
      }
      if (!signal.aborted) timer = setTimeout(refresh, interval * 2 ** failures);
    };
    const resume = () => { if (!document.hidden) void refresh(); };
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    timer = setTimeout(refresh, interval);
    return () => {
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener("focus", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [workspaceId, documentId, page, ocrState]);
}
