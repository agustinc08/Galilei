import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { lostDocumentAccess } from "@/lib/use-workspace-document-refresh";
import styles from "../../../copernic-search.module.css";

export type ReviewPage = {
  pageNumber: number;
  text: string;
  textKind?: "NATIVE" | "OCR";
  ocrConfidence?: number | null;
  ocrPageId?: string;
  ocrRevision?: number;
};

type Props = {
  path: string;
  current: ReviewPage;
  editable: boolean;
  onSaved: (value: ReviewPage) => void;
  onUnavailable: (cause: unknown) => void;
};

export function WorkspaceTranscript({ path, current, editable, onSaved, onUnavailable }: Props) {
  const [draft, setDraft] = useState<ReviewPage | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const stale = draft && (draft.ocrRevision !== current.ocrRevision || draft.ocrPageId !== current.ocrPageId);
  const save = async () => {
    if (!draft || stale || pending || !editable) return;
    setPending(true);
    setError("");
    try {
      const { revision } = await api.patch<{ revision: number }>(path + "/ocr", {
        pageNumber: draft.pageNumber, pageId: draft.ocrPageId, revision: draft.ocrRevision, text: draft.text,
      });
      onSaved({ ...draft, text: draft.text.trim(), ocrRevision: revision });
      setDraft(null);
    } catch (cause) {
      if (lostDocumentAccess(cause)) return onUnavailable(cause);
      setError(cause instanceof ApiError ? cause.message : "No pudimos confirmar el guardado. Conservamos el texto para que vuelvas a intentarlo.");
    } finally {
      setPending(false);
    }
  };
  return (
    <details className={styles.workspaceOcrPanel}>
      <summary>Transcripción de la página {current.pageNumber} · {current.ocrRevision ? "Aprobada · versión " + current.ocrRevision : "Sin revisión"}</summary>
      <p>Cotejá el texto con la imagen del PDF antes de aprobarlo o citarlo.</p>
      {editable && draft ? (
        <>
          <label>Texto de la transcripción
            <textarea rows={8} maxLength={50000} style={{ display: "block", width: "100%", resize: "vertical" }}
              value={draft.text} disabled={pending}
              onChange={(event) => setDraft({ ...draft, text: event.target.value })} />
          </label>
          {stale && <p role="alert">Otra persona actualizó esta página. Copiá tus cambios antes de cancelar y cotejá la nueva versión.</p>}
          {error && <p role="alert">{error}</p>}
          <button type="button" className={styles.workspaceOcrButton} disabled={pending || !!stale || !draft.text.trim()} onClick={() => void save()}>
            {pending ? "Guardando…" : "Aprobar transcripción"}
          </button>
          <button type="button" disabled={pending} className={styles.workspaceOcrCancel} onClick={() => setDraft(null)}>Cancelar</button>
        </>
      ) : (
        <>
          <p style={{whiteSpace:"pre-wrap", overflowWrap:"anywhere", maxHeight:"18rem", overflow:"auto"}}>{current.text}</p>
          {editable && <button type="button" className={styles.workspaceOcrButton} onClick={() => { setError(""); setDraft(current); }}>Revisar página</button>}
        </>
      )}
    </details>
  );
}
