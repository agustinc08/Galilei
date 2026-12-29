"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDialogFocus } from "@/hooks/use-dialog-focus";
import { downloadUploadIssues } from "@/lib/upload-issues-report";
import { corpusDocumentStatusLabel } from "@/lib/corpus-document-status";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { LineIcon } from "@/components/ui/LineIcon";
import { CorpusPdfViewer } from "../corpus/[id]/CorpusPdfViewer";
import { PersonalOrganizer, type Selection } from "./PersonalOrganizer";
import styles from "./personal.module.css";
import {
  inspectPersonalFolderFiles,
  batchPersonalFiles,
  type PersonalFolderFile,
  type PersonalFolderOmission,
  type PersonalFolderSelection,
} from "./personal-folder-upload";

type PersonalFolder = {
  id: string;
  parentId: string | null;
  name: string;
  visibilityLabel: string;
  _count: { documents: number; children: number };
};
type ShareWorkspace = {
  id: string;
  name: string;
  role: "ADMIN" | "EDITOR" | "VIEWER";
};
type PersonalDocument = {
  documentId: string;
  createdAt: string;
  folder: { id: string; name: string } | null;
  document: {
    updatedAt: string;
    title: string;
    status: string;
    file: { filename: string; mimeType: string; sizeBytes: number } | null;
    extraction: { status: string; pageCount: number } | null;
  };
};
type SearchResult = {
  sourceId: string;
  title: string | null;
  snippet: string | null;
  metadata: Record<string, string | number | boolean | null>;
  matchedIn?: string[];
};
type PersonalContentSearchPage = {
  total: number;
  totalExact?: boolean;
  hasMore?: boolean;
  partial?: boolean;
  results: SearchResult[];
};
type PersonalSearchProgress = {
  term: string;
  contentPage: number | null;
  namePage: number | null;
  contentUnavailable: boolean;
  nameUnavailable: boolean;
  contentUncertain: boolean;
};
const SEARCH_PAGE_SIZE = 100;

type PersonalNameSearchPage = {
  total: number;
  results: Array<{
    documentId: string;
    title: string;
    filename: string;
    status: string;
    matchedIn: string[];
  }>;
};
type FolderUploadOutcome = {
  name: string;
  status: "ADDED" | "DUPLICATE" | "ERROR";
  message?: string;
};
type FolderUploadReport = {
  total: number;
  processed: number;
  added: number;
  duplicates: number;
  errors: number;
  omitted: PersonalFolderOmission[];
  outcomes: FolderUploadOutcome[];
  done: boolean;
};

function countLabel(count: number, singular: string, plural = singular + "s") {
  return `${count} ${count === 1 ? singular : plural}`;
}

function alreadySaved(count: number) {
  return countLabel(count, "ya estaba guardado", "ya estaban guardados");
}

function folderLookupKey(parentId: string | null, name: string) {
  return `${parentId ?? "ROOT"}\u0000${name}`;
}

export default function PersonalDocumentsPage() {
  const [organizing,setOrganizing]=useState<Selection|null>(null);
  const [folders, setFolders] = useState<PersonalFolder[]>([]);
  const [documents, setDocuments] = useState<PersonalDocument[]>([]);
  const [listPage, setListPage] = useState(1);
  const [listTotal, setListTotal] = useState(0);
  const listPageSize = 25;
  const [folderId, setFolderId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null);
  const [searchProgress, setSearchProgress] = useState<PersonalSearchProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [newFolder, setNewFolder] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [folderSelection, setFolderSelection] = useState<PersonalFolderSelection>({ files: [], omitted: [], errors: [] });
  const [folderReport, setFolderReport] = useState<FolderUploadReport | null>(null);
  const [directoryPickerSupported, setDirectoryPickerSupported] = useState(false);
  const [selectedFolderName, setSelectedFolderName] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const previewRequest = useRef(0);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewType, setPreviewType] = useState("");
  const [previewTitle, setPreviewTitle] = useState("");
  const [previewPage, setPreviewPage] = useState(1);
  const [previewPageCount, setPreviewPageCount] = useState(0);
  const [shareableWorkspaces, setShareableWorkspaces] = useState<ShareWorkspace[]>([]);
  const [shareDialogDocumentId, setShareDialogDocumentId] = useState<string | null>(null);
  const { dialogRef, cancelRef, rememberTrigger } = useDialogFocus({
    open: Boolean(shareDialogDocumentId),
    busy,
    onDismiss: () => setShareDialogDocumentId(null),
  });
  const [shareWorkspaceId, setShareWorkspaceId] = useState("");

  const visibleFolders = useMemo(() => folders.filter((folder) => folder.parentId === folderId), [folders, folderId]);
  const parentId = folderId ? folders.find((folder) => folder.id === folderId)?.parentId ?? null : null;
  const currentPath = useMemo(() => {
    const segments: string[] = [];
    let current = folderId;
    while (current) {
      const folder = folders.find((item) => item.id === current);
      if (!folder) break;
      segments.unshift(folder.name);
      current = folder.parentId;
    }
    return segments;
  }, [folderId, folders]);

  const loadPersonalData = useCallback((currentFolderId: string | null, page: number) => Promise.all([
      api.get<PersonalFolder[]>("personal/folders"),
      api.get<{ items: PersonalDocument[]; total: number } | PersonalDocument[]>("personal/documents", { query: { folderId: currentFolderId ?? "ROOT", page, pageSize: listPageSize } }),
    ]), []);

  const refresh = useCallback(async () => {
    const [nextFolders, nextDocuments] = await loadPersonalData(folderId, listPage);
    setFolders(nextFolders);
    setDocuments(Array.isArray(nextDocuments) ? nextDocuments : nextDocuments.items);
        const total = Array.isArray(nextDocuments) ? nextDocuments.length : nextDocuments.total;
        setListTotal(total);
        const lastPage = Math.max(1, Math.ceil(total / listPageSize));
        if (listPage > lastPage) setListPage(lastPage);
  }, [folderId, listPage, loadPersonalData]);

  function navigateToFolder(nextFolderId: string | null) {
    if (busy) return;
    setError("");
    setSearchResults(null);
    if (nextFolderId === folderId) return;
    closePreview();
    setLoading(true);
    setLoadError("");
    setListPage(1);
    setFolderId(nextFolderId);
  }

  useEffect(() => {
    let active = true;
    void loadPersonalData(folderId, listPage)
      .then(([nextFolders, nextDocuments]) => {
        if (!active) return;
        setFolders(nextFolders);
        setDocuments(Array.isArray(nextDocuments) ? nextDocuments : nextDocuments.items);
        const total = Array.isArray(nextDocuments) ? nextDocuments.length : nextDocuments.total;
        setListTotal(total);
        const lastPage = Math.max(1, Math.ceil(total / listPageSize));
        if (listPage > lastPage) setListPage(lastPage);
      })
      .catch((cause: unknown) => {
        if (active) {
          setDocuments([]);
          setListTotal(0);
          setError(message(cause));
          setLoadError("No pudimos cargar esta carpeta.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [folderId, listPage, loadPersonalData, loadAttempt]);

  useEffect(() => {
    setDirectoryPickerSupported("webkitdirectory" in document.createElement("input"));
  }, []);

  useEffect(() => {
    let active = true;
    void api.get<ShareWorkspace[]>("workspaces/mine")
      .then((rows) => {
        if (!active) return;
        const eligible = rows.filter((workspace) => workspace.role === "ADMIN" || workspace.role === "EDITOR");
        setShareableWorkspaces(eligible);
        setShareWorkspaceId((current) => eligible.some((workspace) => workspace.id === current) ? current : eligible[0]?.id ?? "");
      })
      .catch((cause: unknown) => {
        if (active) setError(message(cause));
      });
    return () => { active = false; };
  }, []);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  useEffect(() => () => {
    previewRequest.current += 1;
  }, []);

  async function createFolder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newFolder.trim()) return;
    setBusy(true);
    setError("");
    try {
      await api.post("personal/folders", { name: newFolder, parentId: folderId });
      setNewFolder("");
      setNotice("La carpeta quedó guardada en Mis documentos.");
      await refresh();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  async function uploadFiles(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedFiles.length) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const results: Array<{ status: string; message?: string }> = [];
      let destination = "Mis documentos";
      let access = "privado";
      for (const batch of batchPersonalFiles(selectedFiles.map((file) => ({ file })))) {
        const form = new FormData();
        batch.forEach(({ file }) => form.append("files", file, file.name));
        try {
          const result = await api.post<{ destination: string; access: string; results: Array<{ status: string; title?: string; message?: string }> }>(
        `personal/documents/upload${folderId ? `?folderId=${encodeURIComponent(folderId)}` : ""}`,
        form,
      );
          results.push(...result.results);
          destination = result.destination;
          access = result.access;
        } catch (cause) {
          results.push(...batch.map(() => ({ status: "ERROR", message: message(cause) })));
        }
      }
      const failed = results.filter((item) => item.status === "ERROR");
      setNotice(failed.length
        ? `${countLabel(results.length - failed.length, "archivo cargado", "archivos cargados")} · ${countLabel(failed.length, "no se pudo procesar", "no se pudieron procesar")}.`
        : `${countLabel(results.length, "archivo guardado", "archivos guardados")} en ${destination}. Acceso: ${access}.`,
      );
      if (failed.length) setError(failed.map((item) => item.message).filter(Boolean).join(" "));
      setSelectedFiles([]);
      await refresh();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  function selectFolderFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const selectedFiles = Array.from(event.currentTarget.files ?? []);
    const rootName = selectedFiles[0]?.webkitRelativePath.replaceAll("\\", "/").split("/")[0] ?? "";
    setSelectedFolderName(rootName);
    const selected = inspectPersonalFolderFiles(selectedFiles);
    setFolderSelection(selected);
    setFolderReport(null);
    setNotice("");
    setError("");
    event.currentTarget.value = "";
  }

  async function uploadFolder() {
    if (!folderSelection.files.length || busy) return;
    const entries = folderSelection.files;
    const outcomes: FolderUploadOutcome[] = folderSelection.errors.map((item) => ({
      name: item.name,
      status: "ERROR",
      message: item.reason,
    }));
    const report: FolderUploadReport = {
      total: entries.length + outcomes.length,
      processed: outcomes.length,
      added: 0,
      duplicates: 0,
      errors: outcomes.length,
      omitted: folderSelection.omitted,
      outcomes,
      done: false,
    };
    setFolderReport(report);
    setBusy(true);
    setError("");
    setNotice("");

    const recordOutcome = (outcome: FolderUploadOutcome) => {
      outcomes.push(outcome);
      setFolderReport((current) => current ? {
        ...current,
        processed: current.processed + 1,
        added: current.added + Number(outcome.status === "ADDED"),
        duplicates: current.duplicates + Number(outcome.status === "DUPLICATE"),
        errors: current.errors + Number(outcome.status === "ERROR"),
        outcomes: [...outcomes],
      } : current);
    };

    try {
      const folderIds = new Map<string, string>();
      folders.forEach((folder) => folderIds.set(folderLookupKey(folder.parentId, folder.name), folder.id));
      const uploadsByFolder = new Map<string, { folderId: string | null; files: PersonalFolderFile[] }>();

      for (const entry of entries) {
        try {
          let destinationFolderId = folderId;
          for (const name of entry.relativeFolders) {
            const key = folderLookupKey(destinationFolderId, name);
            let childId = folderIds.get(key);
            if (!childId) {
              const created = await api.post<{ id: string }>("personal/folders", {
                name,
                parentId: destinationFolderId,
              });
              childId = created.id;
              folderIds.set(key, childId);
            }
            destinationFolderId = childId;
          }
          const groupKey = destinationFolderId ?? "ROOT";
          const group = uploadsByFolder.get(groupKey) ?? { folderId: destinationFolderId, files: [] };
          group.files.push(entry);
          uploadsByFolder.set(groupKey, group);
        } catch (cause) {
          recordOutcome({ name: entry.displayPath, status: "ERROR", message: message(cause) });
        }
      }

      for (const group of uploadsByFolder.values()) {
        for (const batch of batchPersonalFiles(group.files)) {
          const form = new FormData();
          batch.forEach(({ file }) => form.append("files", file, file.name));
          const endpoint = `personal/documents/folder-upload${group.folderId ? `?folderId=${encodeURIComponent(group.folderId)}` : ""}`;
          try {
            const result = await api.post<{ results: Array<{ status: string; duplicate?: boolean; nameCollision?: boolean; message?: string }> }>(endpoint, form);
            batch.forEach((entry, index) => {
              const item = result.results[index];
              if (!item) {
                recordOutcome({ name: entry.displayPath, status: "ERROR", message: "No recibimos el resultado de este archivo." });
              } else if (item.status === "ERROR") {
                recordOutcome({ name: entry.displayPath, status: "ERROR", message: item.message || "No se pudo procesar este archivo." });
              } else if (item.duplicate) {
                recordOutcome({ name: entry.displayPath, status: "DUPLICATE", message: "Este archivo ya existe en esta carpeta; no se agregó otra copia." });
              } else if (item.nameCollision) {
                recordOutcome({ name: entry.displayPath, status: "ADDED", message: "Se agregó sin reemplazar el anterior. En esta carpeta ya había un archivo con el mismo nombre y distinto contenido." });
              } else {
                recordOutcome({ name: entry.displayPath, status: "ADDED" });
              }
            });
          } catch (cause) {
            batch.forEach((entry) => recordOutcome({ name: entry.displayPath, status: "ERROR", message: message(cause) }));
          }
        }
      }

      const finished = { ...report, processed: outcomes.length, added: outcomes.filter((item) => item.status === "ADDED").length,
        duplicates: outcomes.filter((item) => item.status === "DUPLICATE").length,
        errors: outcomes.filter((item) => item.status === "ERROR").length, outcomes: [...outcomes], done: true };
      setFolderReport(finished);
      setNotice([
        countLabel(finished.added, "documento incorporado", "documentos incorporados"),
        alreadySaved(finished.duplicates),
        countLabel(finished.omitted.length, "omitido"),
        `${finished.errors} con error.`,
      ].join(" · "));
      await refresh();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  async function loadSearch(progress: PersonalSearchProgress, previous: SearchResult[]) {
    if (busy) return;
    setBusy(true);
    setError("");
    const next = { ...progress };
    const merged = new Map(previous.map((result) => [result.sourceId, { ...result }]));
    try {
      const [content, names] = await Promise.allSettled([
        progress.contentPage === null
          ? Promise.resolve(null)
          : api.get<PersonalContentSearchPage | null>("personal/search", {
            query: { q: progress.term, folderId: folderId ?? undefined, page: progress.contentPage, pageSize: SEARCH_PAGE_SIZE },
          }),
        progress.namePage === null
          ? Promise.resolve(null)
          : api.get<PersonalNameSearchPage>("personal/search/names", {
            query: { q: progress.term, folderId: folderId ?? undefined, page: progress.namePage, pageSize: SEARCH_PAGE_SIZE },
          }),
      ]);
      const denied = [content, names].find(
        (result) => result.status === "rejected" && result.reason instanceof ApiError && [401, 403, 404].includes(result.reason.status),
      );
      if (denied?.status === "rejected") {
        closePreview();
        setSearchResults([]);
        setSearchProgress(null);
        setError("No pudimos acceder a la búsqueda. Revisá tus permisos o volvé a ingresar.");
        return;
      }
      if (progress.contentPage !== null) {
        if (content.status === "fulfilled" && content.value) {
          const result = content.value;
          for (const row of result.results) {
            const existing = merged.get(row.sourceId);
            merged.set(row.sourceId, {
              ...row,
              metadata: { ...existing?.metadata, ...row.metadata },
              matchedIn: Array.from(new Set([...(existing?.matchedIn ?? []), "CONTENT"])),
            });
          }
          next.contentUnavailable = result.partial === true;
          next.contentUncertain = result.totalExact === false;
          if (!next.contentUnavailable) {
            const more = result.hasMore === true || (result.totalExact !== false && progress.contentPage * SEARCH_PAGE_SIZE < result.total);
            next.contentPage = more ? progress.contentPage + 1 : null;
          }
        } else {
          next.contentUnavailable = true;
        }
      }
      if (progress.namePage !== null) {
        if (names.status === "fulfilled" && names.value) {
          const result = names.value;
          for (const row of result.results) {
            const existing = merged.get(row.documentId);
            if (existing) {
              merged.set(row.documentId, {
                ...existing,
                metadata: { ...existing.metadata, filename: row.filename, status: row.status },
                matchedIn: Array.from(new Set([...(existing.matchedIn ?? []), ...row.matchedIn])),
              });
            } else {
              merged.set(row.documentId, {
                sourceId: row.documentId,
                title: row.title,
                snippet: null,
                metadata: { filename: row.filename, status: row.status },
                matchedIn: row.matchedIn,
              });
            }
          }
          next.nameUnavailable = false;
          next.namePage = progress.namePage * SEARCH_PAGE_SIZE < result.total ? progress.namePage + 1 : null;
        } else {
          next.nameUnavailable = true;
        }
      }
      setSearchResults(Array.from(merged.values()));
      setSearchProgress(next);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  async function search(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = query.trim();
    if (busy) return;
    if (!term) {
      setSearchResults(null);
      setSearchProgress(null);
      return;
    }
    setSearchResults([]);
    setSearchProgress(null);
    await loadSearch({
      term,
      contentPage: 1,
      namePage: term.length >= 2 ? 1 : null,
      contentUnavailable: false,
      nameUnavailable: false,
      contentUncertain: false,
    }, []);
  }

  async function preview(documentId: string, title: string) {
    const request = ++previewRequest.current;
    setPreviewLoading(true);
    setError("");
    setPreviewUrl(null);
    setPreviewType("");
    setPreviewId(documentId);
    setPreviewTitle(title);
    setPreviewPage(1);
    setPreviewPageCount(0);
    try {
      const blob = await api.download(`personal/documents/${documentId}/file`);
      if (request !== previewRequest.current) return;
      setPreviewType(blob.type.split(";", 1)[0]?.trim().toLowerCase() ?? "");
      setPreviewUrl(URL.createObjectURL(blob));
    } catch (cause) {
      if (request === previewRequest.current) setError(message(cause));
    } finally {
      if (request === previewRequest.current) setPreviewLoading(false);
    }
  }

  function closePreview() {
    previewRequest.current += 1;
    setPreviewLoading(false);
    setPreviewUrl(null);
    setPreviewType("");
    setPreviewId(null);
    setPreviewTitle("");
    setPreviewPage(1);
    setPreviewPageCount(0);
  }

  async function downloadFile(documentId: string, filename: string) {
    try {
      const blob = await api.download(`personal/documents/${documentId}/file`, { query: { download: true } });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(message(cause));
    }
  }

  function openShareDialog(documentId: string, trigger: HTMLButtonElement) {
    if (!shareableWorkspaces.length) return;
    rememberTrigger(trigger);
    setShareWorkspaceId((current) => shareableWorkspaces.some((workspace) => workspace.id === current) ? current : shareableWorkspaces[0].id);
    setShareDialogDocumentId(documentId);
  }

  async function sharePersonalDocument() {
    if (!shareDialogDocumentId || !shareWorkspaceId) return;
    const destination = shareableWorkspaces.find((workspace) => workspace.id === shareWorkspaceId);
    if (!destination) return;
    setBusy(true);
    setError("");
    try {
      await api.patch(`personal/documents/${shareDialogDocumentId}/share`, {
        workspaceId: destination.id,
        confirmAccessChange: true,
      });
      if (previewId === shareDialogDocumentId) closePreview();
      setShareDialogDocumentId(null);
      setSearchResults(null);
      setQuery("");
      setNotice(`El documento ahora está compartido con ${destination.name}.`);
      await refresh();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  const searchHasMore = searchProgress !== null && (searchProgress.contentPage !== null || searchProgress.namePage !== null);
  const searchIncomplete = searchProgress !== null && (searchProgress.contentUnavailable || searchProgress.nameUnavailable || searchProgress.contentUncertain);
  const results: SearchResult[] = searchResults ?? documents.map((row) => ({
    sourceId: row.documentId,
    title: row.document.title,
    snippet: null,
    metadata: { filename: row.document.file?.filename ?? row.document.title, status: row.document.status },
  }));

  return (
    <div className={styles.page}>
      <PageHeader title="Mis documentos" description="Sólo vos podés verlos." />
      <div className={styles.privateNotice} role="note">
        <LineIcon name="lock" className={styles.privateIcon} />
        <div><strong>Acceso privado</strong><span>Estos documentos pertenecen a tu cuenta y no aparecen en las salas, juzgados ni en la búsqueda general.</span></div>
      </div>

      {notice ? <p className={styles.notice} role="status">{notice}</p> : null}
      {error ? <p className={styles.error} role="alert">{error}</p> : null}

      <div className={styles.columns}>
          <Card className={styles.folderUploadCard}>
            <div className={styles.folderUploadHeader}>
              <div>
                <h2>Subir carpeta completa</h2>
                <p>Elegí una carpeta de tu equipo. Galilei conserva las subcarpetas e incorpora sólo archivos PDF, DOC y DOCX válidos de hasta 20 MiB.</p>
              </div>
              <div className={styles.uploadPromise}>
                <span><strong>Destino</strong>{folderId ? currentPath.join(" › ") : "Mis documentos"}</span>
                <span><strong>Acceso</strong>Sólo vos</span>
              </div>
            </div>
            <div className={styles.folderUpload}>
              <input
                ref={(element) => {
                  element?.setAttribute("webkitdirectory", "");
                }}
                id="personal-folder-upload"
                className={styles.filePickerInput}
                type="file"
                multiple
                accept=".pdf,.doc,.docx"
                onChange={selectFolderFiles}
                disabled={!directoryPickerSupported || busy}
                aria-describedby="personal-folder-upload-help"
                aria-label="Carpeta del equipo"
              />
              <label className={styles.filePicker} htmlFor="personal-folder-upload">
                <span className={styles.filePickerButton}>Elegir carpeta</span>
                <span className={styles.filePickerSummary} aria-live="polite">
                  {selectedFolderName
                    ? `${selectedFolderName} · ${countLabel(folderSelection.files.length, "válido")} · ${countLabel(folderSelection.omitted.length, "omitido")}`
                    : "Elegí una carpeta de tu equipo"}
                </span>
              </label>
              <p id="personal-folder-upload-help" className={styles.fieldHelp}>
                Antes de subir, revisá el resumen detectado. Se omiten imágenes, archivos ocultos o temporales, ejecutables y archivos comprimidos.
              </p>
              {!directoryPickerSupported ? <p className={styles.fieldHelp}>Este navegador no permite elegir carpetas. Abrí Galilei en un navegador compatible para usar esta opción.</p> : null}
              {folderSelection.files.length || folderSelection.omitted.length || folderSelection.errors.length ? (
                <p className={styles.selectionSummary} role="status">
                  {countLabel(folderSelection.files.length, "documento listo", "documentos listos")} ·{" "}
                  {countLabel(folderSelection.omitted.length, "omitido")} · {folderSelection.errors.length} con error previo.
                </p>
              ) : <p className={styles.uploadEmptyState}>Al elegir una carpeta vas a ver acá el destino y la cantidad de archivos válidos.</p>}
              {folderSelection.omitted.length ? (
                <details className={styles.fileDetails}>
                  <summary>Ver archivos omitidos ({folderSelection.omitted.length})</summary>
                  <ul>{folderSelection.omitted.slice(0, 50).map((item, index) => <li key={`${item.name}-${index}`}><span>{item.name}</span><small>{item.reason}</small></li>)}</ul>
                </details>
              ) : null}
              {folderSelection.errors.length ? (
                <details className={styles.fileDetails}>
                  <summary>Ver archivos con error antes de cargar ({folderSelection.errors.length})</summary>
                  <ul>{folderSelection.errors.slice(0, 50).map((item, index) => <li key={`${item.name}-${index}`}><span>{item.name}</span><small>{item.reason}</small></li>)}</ul>
                </details>
              ) : null}
              <div className={styles.uploadAction}>
                <Button type="button" onClick={() => void uploadFolder()} disabled={busy || !folderSelection.files.length}>
                  {busy && folderReport && !folderReport.done ? "Procesando carpeta…" : "Incorporar documentos válidos"}
                </Button>
              </div>
              {folderReport ? (
                <div className={styles.folderProgress}>
                  <p role="status" aria-live="polite">
                    {folderReport.done ? "Carpeta procesada." : "Analizando carpeta…"}{" "}
                    {countLabel(folderReport.processed, "procesado")}, {countLabel(Math.max(0, folderReport.total - folderReport.processed), "pendiente")},{" "}
                    {countLabel(folderReport.omitted.length, "omitido")} y {folderReport.errors} con error.
                  </p>
                  <progress max={Math.max(1, folderReport.total)} value={folderReport.processed} aria-label="Progreso de carga de carpeta" />
                  <p className={styles.fieldHelp}>{countLabel(folderReport.added, "incorporado")} · {alreadySaved(folderReport.duplicates)}</p>
                  {folderReport.done && (folderReport.errors > 0 || folderReport.omitted.length > 0) ? (
                    <Button type="button" variant="secondary" onClick={() => downloadUploadIssues([
                      ...folderReport.outcomes.filter((item) => item.status === "ERROR").map((item) => ({ name: item.name, status: "Error", reason: item.message ?? "No se pudo procesar" })),
                      ...folderReport.omitted.map((item) => ({ name: item.name, status: "Omitido", reason: item.reason })),
                    ])}>Descargar informe de archivos pendientes</Button>
                  ) : null}
                  {folderReport.outcomes.length ? (
                    <details className={styles.fileDetails}>
                      <summary>Ver resultado por documento ({folderReport.outcomes.length})</summary>
                      <ul>{folderReport.outcomes.slice(0, 100).map((item, index) => <li key={`${item.name}-${index}`}><span>{item.name}</span><small>{item.message || (item.status === "ADDED" ? "Incorporado" : item.status === "DUPLICATE" ? "Ya estaba guardado" : "No se pudo procesar")}</small></li>)}</ul>
                    </details>
                  ) : null}
                </div>
              ) : null}
            </div>
          </Card>
        <section className={styles.left} aria-label="Carpetas y documentos personales">
          <Card>
            <div className={styles.sectionHeader}>
              <div>
                <h2>Carpetas</h2>
                <p>Privadas para vos</p>
              </div>
              {folderId ? <button className={styles.secondary} disabled={busy} onClick={() => navigateToFolder(parentId)}>Volver</button> : null}
            </div>
            <button type="button" className={styles.secondary} disabled={busy} onClick={()=>setOrganizing({archives:true})}>Archivados</button>
            <div className={styles.breadcrumb} aria-label="Ubicación actual">
              <button disabled={busy} onClick={() => navigateToFolder(null)}>Mis documentos</button>
              {currentPath.map((name, index) => <span key={`${name}-${index}`}>› {name}</span>)}
            </div>
            <ul className={styles.folderList}>
              {visibleFolders.map((folder) => (
                <li key={folder.id} className={styles.manageFolder}>
                  <button className={styles.folderButton} disabled={busy} onClick={() => navigateToFolder(folder.id)}>
                    <LineIcon name="folder" className={styles.folderIcon} /><span>{folder.name}</span><small>{folder._count.documents}</small>
                  </button>
                  <button type="button" className={styles.textButton} disabled={busy} aria-label={"Renombrar carpeta "+folder.name} onClick={()=>setOrganizing({folder})}>Renombrar</button>
                </li>
              ))}
              {loading ? <li className={styles.empty} aria-hidden="true">Cargando carpetas…</li> : null}
              {!loading && !loadError && !visibleFolders.length ? <li className={styles.empty}>Todavía no hay carpetas acá.</li> : null}
            </ul>
            <form className={styles.inlineForm} onSubmit={createFolder}>
              <Input id="personal-folder-name" label="Nueva carpeta" value={newFolder} onChange={(event) => setNewFolder(event.target.value)} maxLength={100} />
              <Button type="submit" variant="secondary" disabled={busy || !newFolder.trim()}>Crear</Button>
            </form>
          </Card>

          <Card>
            <h2>Subir documentos individuales</h2>
            <p className={styles.fieldHelp}>Para archivos sueltos, también se admiten TXT, RTF y ODT.</p>
            <form className={styles.uploadForm} onSubmit={uploadFiles}>
              <label htmlFor="personal-upload-files">Elegí uno o más documentos</label>
              <input id="personal-upload-files" className={styles.filePickerInput} type="file" multiple accept=".pdf,.txt,.rtf,.doc,.docx,.odt" onChange={(event) => setSelectedFiles(Array.from(event.currentTarget.files ?? []))} />
              <label className={styles.filePicker} htmlFor="personal-upload-files">
                <span className={styles.filePickerButton}>Elegir archivos</span>
                <span className={styles.filePickerSummary} aria-live="polite">
                  {selectedFiles.length
                    ? `${selectedFiles.length} ${selectedFiles.length === 1 ? "archivo seleccionado" : "archivos seleccionados"}`
                    : "Todavía no elegiste archivos"}
                </span>
              </label>
              <button className={styles.primary} disabled={busy || !selectedFiles.length}>{busy ? "Procesando…" : "Guardar en Mis documentos"}</button>
            </form>
          </Card>
        </section>

        <section className={styles.right} aria-label="Buscar y ver documentos personales">
          <Card>
            <form className={styles.searchForm} onSubmit={search}>
              <Input id="personal-search" label="Buscar en Mis documentos" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Palabra o frase" />
              <Button type="submit" disabled={busy || !query.trim()}>Buscar</Button>
            </form>
            <div className={styles.resultsHeader}>
              <h2>{searchResults
                ? `Resultados (${searchResults.length} ${searchResults.length === 1 ? "encontrado" : "encontrados"} hasta ahora)`
                : "Documentos"}</h2>
              {searchResults ? <button className={styles.secondary} disabled={busy} onClick={() => { setSearchResults(null); setSearchProgress(null); }}>Ver carpeta</button> : null}
            </div>
            {searchResults && searchProgress ? <p className={styles.fieldHelp}>Búsqueda realizada: <strong>{searchProgress.term}</strong> · {folderId ? currentPath.join(" › ") : "Todos mis documentos"}</p> : null}
            {searchResults && searchHasMore ? (
              <p className={styles.fieldHelp} role="status">Puede haber más documentos. Cargá más resultados o agregá una palabra específica para acotar la búsqueda.</p>
            ) : null}
            {searchResults && searchIncomplete ? (
              <p className={styles.fieldHelp} role="status">{searchProgress?.contentUnavailable ? "No pudimos completar la búsqueda por contenido. " : ""}{searchProgress?.nameUnavailable ? "No pudimos completar la búsqueda por nombre. " : ""}{searchProgress?.contentUncertain && !searchProgress.contentUnavailable ? "El total de coincidencias por contenido no es exacto. " : ""}Los resultados disponibles pueden ser parciales.</p>
            ) : null}
            {busy && searchResults ? <p role="status" className={styles.fieldHelp}>Buscando documentos…</p> : null}
            <ul className={styles.documentList}>
              {loading ? <li className={styles.empty} role="status">Cargando documentos…</li> : null}
              {!loading && loadError ? (
                <li className={styles.empty}>
                  <span role="alert">No pudimos cargar tus documentos.</span>{" "}
                  <button className={styles.textButton} type="button" onClick={() => {
                    setError("");
                    setLoading(true);
                    setLoadError("");
                    setLoadAttempt((attempt) => attempt + 1);
                  }}>Reintentar</button>
                </li>
              ) : null}
              {!loading && !loadError ? results.map((result, index) => {
                const filename = String(result.metadata.filename ?? result.title ?? "documento");
                const entry = !searchResults ? documents[index] : undefined;
                return <li key={result.sourceId}>
                  <div><strong>{result.title ?? filename}</strong><span>{filename}</span>
                    {result.matchedIn?.includes("FILENAME") ? <small className={styles.matchSource}>Coincidencia en el nombre del archivo</small> : null}
                    {result.matchedIn?.includes("TITLE") && !result.matchedIn.includes("FILENAME") ? <small className={styles.matchSource}>Coincidencia en el título</small> : null}
                    {typeof result.metadata.status === "string" && ["OCR_REQUIRED", "OCR_PROCESSING", "OCR_FAILED", "EXTRACTION_FAILED", "INDEX_PENDING", "EXTRACTED_TRUNCATED", "INVALID_PDF", "ERROR"].includes(result.metadata.status) ? <small className={styles.matchSource}>{corpusDocumentStatusLabel(result.metadata.status)}</small> : null}
                    {result.snippet ? <p>{result.snippet}</p> : null}
                  </div>
                  <div className={styles.rowActions}>
                    <button className={styles.secondary} onClick={() => void preview(result.sourceId, result.title ?? filename)}>Vista previa</button>
                    <button className={styles.textButton} onClick={() => void downloadFile(result.sourceId, filename)}>Descargar</button>
                    {entry?.document.updatedAt && <button className={styles.secondary} type="button" disabled={busy} onClick={()=>setOrganizing({item:{documentId:entry.documentId,filename,version:entry.document.updatedAt,folderId:entry.folder?.id??null}})}>Organizar</button>}
                    {shareableWorkspaces.length ? <button className={styles.secondary} disabled={busy} onClick={(event) => openShareDialog(result.sourceId, event.currentTarget)}>Compartir con una dependencia</button> : null}
                  </div>
                </li>;
              }) : null}
              {!loading && !loadError && !results.length && !(searchResults && (busy || !searchProgress || searchIncomplete || searchHasMore)) ? <li className={styles.empty}>{searchResults ? "No encontramos documentos con ese texto. Probá con menos palabras, una variante del nombre o buscá desde Mis documentos para ampliar el alcance. Los archivos sin texto disponible pueden no aparecer por contenido." : "Todavía no hay documentos en esta carpeta."}</li> : null}
            </ul>
            {!searchResults && !loading && !loadError && listTotal > listPageSize ? (
              <nav aria-label="Páginas de Mis documentos">
                <Button disabled={busy || listPage <= 1} onClick={() => { closePreview(); setLoading(true); setListPage(listPage - 1); }}>Anterior</Button>
                <span aria-live="polite">Página {listPage} de {Math.ceil(listTotal / listPageSize)} · {listTotal} documentos</span>
                <Button disabled={busy || listPage * listPageSize >= listTotal} onClick={() => { closePreview(); setLoading(true); setListPage(listPage + 1); }}>Siguiente</Button>
              </nav>
            ) : null}

            {searchResults && searchProgress && searchHasMore ? (
              <Button type="button" variant="secondary" disabled={busy} onClick={() => void loadSearch(searchProgress, searchResults)}>
                {searchProgress.contentUnavailable || searchProgress.nameUnavailable ? "Reintentar y cargar más resultados" : "Cargar más resultados"}
              </Button>
            ) : null}
          </Card>

          <Card>
            <div className={styles.sectionHeader}>
              <div><h2>Vista previa</h2><p>{previewTitle || "Elegí un documento para verlo."}</p></div>
              {previewId ? <div className={styles.previewHeaderActions}>
                {previewUrl ? <a className={styles.textButton} href={previewUrl} target="_blank" rel="noopener noreferrer">Abrir completo</a> : null}
                <Button type="button" variant="secondary" onClick={closePreview}>Cerrar</Button>
              </div> : null}
            </div>
            {previewLoading ? <p className={styles.previewEmpty} role="status">Cargando vista previa…</p> : previewUrl && previewType === "application/pdf" && previewId ? <>
              <div className={styles.previewControls}>
                <button className={styles.secondary} type="button" disabled={previewPage <= 1} onClick={() => setPreviewPage((page) => Math.max(1, page - 1))}>Página anterior</button>
                <span>{previewPageCount ? `Página ${previewPage} de ${previewPageCount}` : `Página ${previewPage}`}</span>
                <button className={styles.secondary} type="button" disabled={!!previewPageCount && previewPage >= previewPageCount} onClick={() => setPreviewPage((page) => page + 1)}>Página siguiente</button>
              </div>
              <div className={styles.pdfPreview} data-testid="personal-pdf-preview">
                <CorpusPdfViewer
                  key={previewId}
                  file={previewUrl}
                  page={previewPage}
                  matches={[]}
                  activeMatch={0}
                  onLoadSuccess={setPreviewPageCount}
                  structurePath={`personal/documents/${previewId}/structure`}
                  onGoToPage={setPreviewPage}
                />
              </div>
            </> : previewUrl ? <div className={styles.filePreview}><p>La vista previa de este formato no está disponible en el navegador.</p><button className={styles.secondary} onClick={() => previewId && void downloadFile(previewId, previewTitle)}>Descargar documento</button></div> : <div className={styles.previewEmpty}>La vista previa se abrirá acá.</div>}
          </Card>
        </section>
      </div>
      {organizing && <PersonalOrganizer selection={organizing} folders={folders}
        onClose={()=>setOrganizing(null)} onSaved={result=>{
          setOrganizing(null);
          setError("");
          setNotice(result);
          closePreview();
          setSearchResults(null);
          setSearchProgress(null);
          setLoading(true);
          setLoadAttempt(n=>n+1);
        }} />}
      {shareDialogDocumentId ? (
        <div className={styles.modalBackdrop} role="presentation">
          <section
            ref={dialogRef}
            className={styles.modal}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="personal-share-title"
            aria-describedby="personal-share-description"
          >
            <h2 id="personal-share-title">Confirmar cambio de acceso</h2>
            <label htmlFor="personal-share-workspace">Compartir con</label>
            <select
              id="personal-share-workspace"
              value={shareWorkspaceId}
              onChange={(event) => setShareWorkspaceId(event.target.value)}
            >
              {shareableWorkspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}
            </select>
            <p id="personal-share-description">
              {shareableWorkspaces.find((workspace) => workspace.id === shareWorkspaceId)
                ? `Al compartir este documento, los integrantes autorizados de ${shareableWorkspaces.find((workspace) => workspace.id === shareWorkspaceId)?.name} podrán encontrarlo, verlo y descargarlo.`
                : "Elegí una dependencia para compartir este documento."}
            </p>
            <div className={styles.modalActions}>
              <button ref={cancelRef} className={styles.secondary} type="button" disabled={busy} onClick={() => setShareDialogDocumentId(null)}>Cancelar</button>
              <button className={styles.primary} type="button" disabled={busy || !shareWorkspaceId} onClick={() => void sharePersonalDocument()}>Compartir documento</button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

function message(cause: unknown) {
  return cause instanceof ApiError ? cause.message : "No pudimos completar esta acción. Intentá nuevamente.";
}
