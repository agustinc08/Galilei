"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useRouter, useSearchParams } from "@/lib/router-compat";
import { api, ApiError } from "@/lib/api";
import { documentUploadRetryDelay, normalizeDocumentUploadPolicy, waitForDocumentUploadRetry } from "@/lib/document-upload-policy";
import { corpusDocumentStatusLabel } from "@/lib/corpus-document-status";
import { downloadUploadIssues } from "@/lib/upload-issues-report";
import { formatAuditAction } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { useDialogFocus } from "@/hooks/use-dialog-focus";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { LineIcon } from "@/components/ui/LineIcon";
import styles from "../spaces.module.css";
import manageStyles from "./manage.module.css";
import {
  inspectWorkspaceFolderFiles,
  type WorkspaceFolderFile,
  type WorkspaceFolderSelection,
} from "../workspace-folder-upload";

type WorkspaceRole = "ADMIN" | "EDITOR" | "VIEWER";
type Workspace = {
  id: string;
  code: string;
  name: string;
  type: string;
  role: WorkspaceRole;
};
type AdminWorkspace = Omit<Workspace, "role"> & {
  active: boolean;
  administrators: Array<{
    id: number;
    nombre: string;
    apellido: string | null;
    email: string;
  }>;
};
type Folder = {
  id: string;
  parentId: string | null;
  name: string;
  visibilityScope: "INHERIT" | "PERSONAL" | "DEPENDENCY_SHARED" | "RESTRICTED";
  effectiveVisibilityScope: "PERSONAL" | "DEPENDENCY_SHARED" | "RESTRICTED";
  visibilityLabel: string;
  authorizedCount?: number;
  canManageAccess: boolean;
  _count: { documents: number; children: number };
};
type WorkspaceDocument = {
  documentId: string;
  createdAt: string;
  canMakePersonal: boolean;
  folder: { id: string; name: string; visibilityLabel?: string } | null;
  visibilityLabel?: string;
  uploadedBy: { nombre: string; apellido: string | null };
  document: {
    title: string;
    status: string;
    file: { filename: string; sizeBytes: number } | null;
    extraction: { status: string; pageCount: number } | null;
  };
};
type WorkspaceMember = {
  userId: number;
  role: WorkspaceRole;
  active: boolean;
  user: { nombre: string; apellido: string | null; email: string };
};
type MemberCandidate = {
  id: number;
  nombre: string;
  apellido: string | null;
  email: string;
};
type FolderAccessPerson = {
  userId: number;
  nombre: string;
  apellido: string | null;
};
type ActivityItem = {
  id: number;
  accion: string;
  descripcion: string | null;
  createdAt: string;
  nombre: string;
  apellido: string | null;
};
type SourceRun = {
  id: string;
  status: string;
  scanComplete: boolean;
  filesSeen: number;
  indexedCount: number;
  newCount: number;
  modifiedCount: number;
  unchangedCount: number;
  metadataOnlyCount: number;
  renamedCount: number;
  missingCount: number;
  unsupportedCount: number;
  errorCount: number;
  hashCount: number;
  totalDurationMs: number;
  errorMessage: string | null;
};
type DocumentSource = {
  id: string;
  name: string;
  type: string;
  path: string;
  enabled: boolean;
  status: string;
  lastError: string | null;
  lastSuccessfulScanAt: string | null;
  fileCount: number;
  lastRun: SourceRun | null;
};
type SearchResult = {
  id: string;
  sourceId: string;
  title: string | null;
  date: string | null;
  snippet: string | null;
  metadata: Record<string, string | number | boolean | null>;
};
type SearchPage = {
  total: number;
  totalExact?: boolean;
  partial?: boolean;
  hasMore?: boolean;
  page: number;
  pageSize: number;
  results: SearchResult[];
};
type NameSearch = {
  total: number;
  totalExact: boolean;
  results: Array<{
    documentId: string;
    title: string;
    filename: string;
    status: string;
    uploadedAt: string;
    folder: { id: string; name: string } | null;
  }>;
};
type UploadRow = {
  id: string;
  name: string;
  size: number;
  status: string;
  message?: string;
};
type WorkspaceFolderUploadRow = WorkspaceFolderFile & {
  id: string;
  status: string;
  message?: string;
};
type PendingConfirmation = {
  kind: "member" | "workspace";
  id: string;
  label: string;
  active: boolean;
};
type PendingMoveConfirmation =
  | { kind: "FOLDER_MOVE"; documentId: string; destinationId: string; consequence: string }
  | { kind: "MAKE_PERSONAL"; documentId: string; consequence: string };

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const ROLE_LABEL: Record<WorkspaceRole, string> = {
  ADMIN: "Responsable de la dependencia",
  EDITOR: "Editor",
  VIEWER: "Consulta",
};
const TYPE_LABEL: Record<string, string> = {
  JUZGADO: "Juzgado",
  SALA: "Sala",
  SECRETARIA: "Secretaría",
  DEPENDENCIA: "Dependencia",
};

function friendlyError(cause: unknown, fallback: string) {
  if (!(cause instanceof ApiError)) return fallback;
  if (cause.status === 0)
    return "Se perdió la conexión. Revisá si se guardaron los cambios antes de volver a intentarlo.";
  if (cause.status === 400 && /ya existe una carpeta/iu.test(cause.message))
    return "Ya existe una carpeta con ese nombre en esta ubicación. Elegí otro nombre.";
  if (cause.status === 400 && /ya existe|código.*usado/iu.test(cause.message))
    return "Esa dependencia ya está registrada. Revisá los datos e intentá nuevamente.";
  if (cause.status === 400)
    return "Revisá los datos ingresados e intentá nuevamente.";
  if (cause.status === 401) return "Tu sesión venció. Volvé a ingresar.";
  if (cause.status === 403) return "Tu nivel de acceso no permite realizar esta acción.";
  if (cause.status === 404)
    return "No encontramos este documento o no tenés acceso.";
  if (cause.status === 413) return "El archivo supera el límite de 20 MB.";
  if (cause.status >= 500)
    return "Ocurrió un problema al procesar la solicitud. Podés volver a intentarlo.";
  return fallback;
}

function roleLabel(role?: WorkspaceRole) {
  return role ? ROLE_LABEL[role] : "Sin rol asignado";
}
function typeLabel(type: string) {
  return TYPE_LABEL[type] ?? "Dependencia";
}
const OCR_GUIDANCE = "Abrí el documento para consultar el estado del OCR. Si hace falta, un editor o administrador puede iniciarlo.";
const NAME_COLLISION = "Se agregó sin reemplazar el anterior. En esta carpeta ya había un archivo con el mismo nombre y distinto contenido.";
function statusLabel(status?: string) {
  // La lista informa el estado del original. El visor consulta el OCR de la dependencia.
  return status === "OCR_REQUIRED" ? "OCR del original" : corpusDocumentStatusLabel(status);
}
function uploadMessage(result: { status: string; nameCollision?: boolean }, processingMessage: string) {
  if (result.status === "OCR_REQUIRED") {
    return result.nameCollision ? `${NAME_COLLISION} ${OCR_GUIDANCE}` : OCR_GUIDANCE;
  }
  if (result.nameCollision) return NAME_COLLISION;
  return result.status === "OCR_PROCESSING" ? processingMessage : "Documento incorporado.";
}
function countLabel(count: number, singular: string, plural = singular + "s") {
  return `${count} ${count === 1 ? singular : plural}`;
}
function formatBytes(size: number) {
  return size >= 1024 * 1024
    ? `${(size / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.ceil(size / 1024))} KB`;
}
function formatDate(value?: string | null) {
  if (!value) return "Fecha no disponible";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Fecha no disponible"
    : new Intl.DateTimeFormat("es-AR", { dateStyle: "medium" }).format(date);
}
function folderPath(folderId: string | null | undefined, folders: Folder[]) {
  if (!folderId) return "Todos los documentos";
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const parts: string[] = [];
  let current = byId.get(folderId);
  while (current && parts.length <= folders.length) {
    parts.unshift(current.name);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return parts.join(" / ") || "Todos los documentos";
}

function dependencyBadgeCode(workspace: Pick<Workspace, "code" | "type">) {
  const code = workspace.code.toLocaleUpperCase("es-AR");
  if (workspace.type === "SALA") {
    const letter = code.match(/SALA[^A-Z0-9]*([A-Z0-9])/u)?.[1];
    return `S${letter ?? "A"}`;
  }
  if (workspace.type === "JUZGADO") {
    const number = code.match(/JUZGADO[^0-9]*([0-9]+)/u)?.[1] ?? code.match(/(?:^|[^A-Z])J([0-9]+)/u)?.[1];
    return `J${number ?? "1"}`;
  }
  return code.replace(/[^A-Z0-9]/gu, "").slice(0, 2) || "DP";
}
function workspaceFolderLookupKey(parentId: string | null, name: string) {
  return `${parentId ?? "ROOT"}\u0000${name}`;
}
function highlightedSnippet(snippet: string, query: string) {
  const terms = [...new Set(query.match(/[\p{L}\p{N}]{3,}/gu) ?? [])].sort(
    (a, b) => b.length - a.length,
  );
  if (!terms.length) return snippet;
  const expression = new RegExp(
    `(${terms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")).join("|")})`,
    "giu",
  );
  return snippet
    .split(expression)
    .map((part, index) =>
      terms.some(
        (term) =>
          term.localeCompare(part, undefined, { sensitivity: "accent" }) === 0,
      ) ? (
        <mark key={`${part}-${index}`}>{part}</mark>
      ) : (
        part
      ),
    );
}

export default function PrivateSpacesPage() {
  const directory = useWorkspaceDirectory();
  const params = useSearchParams();
  const requested = params.get("workspaceId");
  const workspaceId = directory.workspaces.find(item => item.id === requested)?.id
    ?? directory.workspaces[0]?.id ?? "";
  // Scope pending files, form drafts and in-flight callbacks to their original location.
  return <WorkspaceLocation
    key={JSON.stringify([workspaceId, params.toString()])}
    directory={directory}
    workspaceId={workspaceId}
  />;
}

function useWorkspaceDirectory() {
  const { user } = useAuth();
  const globalAdmin = user?.rol.nombre === "ADMIN";
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [adminWorkspaces, setAdminWorkspaces] = useState<AdminWorkspace[]>([]);
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [directoryError, setDirectoryError] = useState("");
  const [initialNotice, setInitialNotice] = useState("");

  useEffect(() => {
    let active = true;
    void Promise.all([
      api.get<Workspace[]>("/workspaces/mine"),
      globalAdmin
        ? api.get<AdminWorkspace[]>("/workspaces/admin/list")
        : Promise.resolve([]),
    ])
      .then(([mine, administered]) => {
        if (!active) return;
        setWorkspaces(mine);
        setAdminWorkspaces(administered);
        setDirectoryError("");
      })
      .catch((cause: unknown) => {
        if (active) setDirectoryError(friendlyError(cause, "No se pudieron cargar las dependencias."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [globalAdmin]);

  function navigate(id: string, folder = "", message = "") {
    const params = new URLSearchParams();
    if (id) params.set("workspaceId", id);
    if (folder) params.set("folderId", folder);
    setInitialNotice(message);
    router.replace(params.size ? `/spaces/manage?${params}` : "/spaces/manage");
  }

  return {
    user, globalAdmin, loading, directoryError, navigate, initialNotice,
    workspaces, setWorkspaces, adminWorkspaces, setAdminWorkspaces,
  };
}

function WorkspaceLocation({ directory, workspaceId }: {
  directory: ReturnType<typeof useWorkspaceDirectory>;
  workspaceId: string;
}) {
  const {
    user, globalAdmin, loading, directoryError, navigate, initialNotice,
    workspaces, setWorkspaces, adminWorkspaces, setAdminWorkspaces,
  } = directory;
  const params = useSearchParams();
  const requested = params.get("workspaceId");
  const sameWorkspace = !requested || requested === workspaceId;
  const folderId = (sameWorkspace && params.get("folderId")) || "";
  const [contentState, setContentState] = useState<"pending" | "ready" | "failed">("pending");
  const [folders, setFolders] = useState<Folder[]>([]);
  const [documents, setDocuments] = useState<WorkspaceDocument[]>([]);
  const [searchFolderMode, setSearchFolderMode] = useState<"ALL" | "CURRENT">(
    sameWorkspace && params.get("searchFolderMode") === "CURRENT" ? "CURRENT" : "ALL",
  );
  const [query, setQuery] = useState((sameWorkspace && params.get("q")) || "");
  const [searchPage, setSearchPage] = useState<SearchPage | null>(null);
  const [nameSearch, setNameSearch] = useState<NameSearch | null>(null);
  const restoreSearch = useRef(Boolean(query.trim()));
  const refreshSequence = useRef(0);
  const [pageNumber, setPageNumber] = useState(Math.max(1, Number(params.get("page")) || 1));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<string | { warning: string }>(initialNotice);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [uploadRows, setUploadRows] = useState<UploadRow[]>([]);
  const [directoryPickerSupported, setDirectoryPickerSupported] =
    useState(false);
  const [folderSelection, setFolderSelection] =
    useState<WorkspaceFolderSelection | null>(null);
  const [folderImportRows, setFolderImportRows] = useState<
    WorkspaceFolderUploadRow[]
  >([]);
  const [folderImportRunning, setFolderImportRunning] = useState(false);
  const [folderImportCancelPending, setFolderImportCancelPending] =
    useState(false);
  const [folderImportId, setFolderImportId] = useState("");
  const folderImportCancelRef = useRef(false);
  const [newFolder, setNewFolder] = useState("");
  const [newFolderError, setNewFolderError] = useState("");
  const [newFolderScope, setNewFolderScope] = useState<"INHERIT" | "DEPENDENCY_SHARED" | "RESTRICTED">("DEPENDENCY_SHARED");
  const [restrictedMemberQuery, setRestrictedMemberQuery] = useState("");
  const [restrictedCandidates, setRestrictedCandidates] = useState<MemberCandidate[]>([]);
  const [restrictedSearchAttempted, setRestrictedSearchAttempted] = useState(false);
  const [accessSearchAttempted, setAccessSearchAttempted] = useState(false);
  const [selectedRestrictedUsers, setSelectedRestrictedUsers] = useState<number[]>([]);
  const [manageAccessFolderId, setManageAccessFolderId] = useState("");
  const accessDialogTriggerRef = useRef<HTMLElement | null>(null);
  const [managedAccessUsers, setManagedAccessUsers] = useState<number[]>([]);
  const [managedAccessPeople, setManagedAccessPeople] = useState<FolderAccessPerson[]>([]);
  const [renamingFolderId, setRenamingFolderId] = useState("");
  const [renamedFolder, setRenamedFolder] = useState("");
  const [deletingFolderId, setDeletingFolderId] = useState("");
  const [folderDeleteReason, setFolderDeleteReason] = useState("");
  const [depCode, setDepCode] = useState("");
  const [depName, setDepName] = useState("");
  const [depType, setDepType] = useState("JUZGADO");
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [sources, setSources] = useState<DocumentSource[]>([]);
  const [sourceName, setSourceName] = useState("");
  const [sourcePath, setSourcePath] = useState("");
  const [sourceTestStatus, setSourceTestStatus] = useState("");
  const [sourceBusy, setSourceBusy] = useState(false);
  const [changingLocation, setChangingLocation] = useState(false);
  const locationLocked = busy || uploading || sourceBusy || changingLocation;

  function openLocation(id: string, folder = "") {
    if (locationLocked) return;
    // Router navigation may be deferred. Retire the previous file inputs on
    // this click. The new location mounts with its own queue and loading state.
    if (id !== workspaceId || folder !== folderId) setChangingLocation(true);
    navigate(id, folder);
  }
  const [memberQuery, setMemberQuery] = useState("");
  const [memberCandidates, setMemberCandidates] = useState<MemberCandidate[]>(
    [],
  );
  const [memberRole, setMemberRole] = useState<WorkspaceRole>("VIEWER");
  const [memberRoleDrafts, setMemberRoleDrafts] = useState<
    Record<number, WorkspaceRole>
  >({});
  const [documentMoveTargets, setDocumentMoveTargets] = useState<
    Record<string, string>
  >({});
  const [pendingConfirmation, setPendingConfirmation] =
    useState<PendingConfirmation | null>(null);
  const [pendingMoveConfirmation, setPendingMoveConfirmation] =
    useState<PendingMoveConfirmation | null>(null);
  const [showCreateWorkspace, setShowCreateWorkspace] = useState(false);
  const selectedWorkspace = workspaces.find(
    (workspace) => workspace.id === workspaceId,
  );
  const canEdit =
    selectedWorkspace?.role === "ADMIN" || selectedWorkspace?.role === "EDITOR";
  const currentFolder = folders.find((folder) => folder.id === folderId);
  const effectiveNewFolderScope =
    currentFolder?.effectiveVisibilityScope === "RESTRICTED" &&
    newFolderScope === "DEPENDENCY_SHARED"
      ? "INHERIT"
      : newFolderScope;
  const folderForAccessModal = folders.find((folder) => folder.id === manageAccessFolderId);
  const { dialogRef: confirmationDialogRef, cancelRef: confirmationCancelRef, rememberTrigger } = useDialogFocus({
    open: Boolean(pendingConfirmation || pendingMoveConfirmation),
    busy,
    onDismiss: () => {
      setPendingConfirmation(null);
      setPendingMoveConfirmation(null);
    },
  });
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setDirectoryPickerSupported(
        "webkitdirectory" in document.createElement("input"),
      );
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (!manageAccessFolderId) return;
    document.getElementById("folder-access-search")?.focus();
    return () => {
      const trigger = accessDialogTriggerRef.current;
      if (trigger?.isConnected) trigger.focus();
    };
  }, [manageAccessFolderId]);
  const childFolders = useMemo(
    () => folders.filter((folder) => folder.parentId === (folderId || null)),
    [folders, folderId],
  );
  const orderedFolders = useMemo(
    () =>
      [...folders].sort((a, b) =>
        folderPath(a.id, folders).localeCompare(
          folderPath(b.id, folders),
          "es",
        ),
      ),
    [folders],
  );
  const accessCandidates = useMemo(() => {
    const byId = new Map<number, MemberCandidate>();
    for (const person of managedAccessPeople) {
      byId.set(person.userId, {
        id: person.userId,
        nombre: person.nombre,
        apellido: person.apellido,
        email: "",
      });
    }
    for (const person of restrictedCandidates) byId.set(person.id, person);
    return [...byId.values()].sort((left, right) =>
      `${left.apellido ?? ""} ${left.nombre}`.localeCompare(`${right.apellido ?? ""} ${right.nombre}`, "es"),
    );
  }, [managedAccessPeople, restrictedCandidates]);

  const refresh = useCallback(
    async (nextId: string, nextFolderId = folderId) => {
      if (!nextId) return;
      const requestSequence = ++refreshSequence.current;
      const queryFolder = nextFolderId || "ROOT";
      const [nextFolders, nextDocuments] = await Promise.all([
        api.get<Folder[]>(`/workspaces/${nextId}/folders`),
        api.get<WorkspaceDocument[]>(`/workspaces/${nextId}/documents`, {
          query: { folderId: queryFolder },
        }),
      ]);
      if (requestSequence !== refreshSequence.current) return;
      setFolders(nextFolders);
      setDocuments(nextDocuments);
      setContentState("ready");
      const selected = workspaces.find((workspace) => workspace.id === nextId);
      if (selected?.role === "ADMIN") {
        const [nextMembers, nextActivity] = await Promise.all([
          api.get<WorkspaceMember[]>(`/workspaces/${nextId}/members`),
          api.get<ActivityItem[]>(`/workspaces/${nextId}/activity`),
        ]);
        const nextSources = await api.get<DocumentSource[]>(
          `/workspaces/${nextId}/sources`,
        );
        if (requestSequence !== refreshSequence.current) return;
        setMembers(nextMembers);
        setActivity(nextActivity);
        setSources(nextSources);
        setMemberRoleDrafts(
          Object.fromEntries(
            nextMembers.map((member) => [member.userId, member.role]),
          ),
        );
      } else {
        setMembers([]);
        setActivity([]);
        setSources([]);
      }
    },
    [folderId, workspaces],
  );

  const loadLocation = useCallback(async () => {
    if (!workspaceId || loading) return;
    try {
      await refresh(workspaceId, folderId);
    } catch (cause) {
      setError(friendlyError(cause, "No se pudo cargar este espacio documental."));
      setContentState(current => current === "pending" ? "failed" : current);
    }
  }, [workspaceId, folderId, loading, refresh]);

  useEffect(() => {
    // Synchronize this location with the workspace API.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadLocation();
  }, [loadLocation]);

  useEffect(() => {
    if (
      selectedWorkspace?.role !== "ADMIN" ||
      !sources.some((source) =>
        ["QUEUED", "RUNNING"].includes(source.lastRun?.status ?? ""),
      )
    ) return;
    const timer = window.setInterval(() => {
      void api
        .get<DocumentSource[]>(`/workspaces/${workspaceId}/sources`)
        .then(setSources)
        .catch(() => undefined);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [selectedWorkspace?.role, sources, workspaceId]);

  function clearSearch() {
    setSearchPage(null);
    setNameSearch(null);
  }

  async function testSourceAccess() {
    if (!workspaceId || !sourcePath.trim()) return;
    setSourceBusy(true);
    setSourceTestStatus("");
    setError("");
    try {
      const result = await api.post<{ status: string }>(
        `/workspaces/${workspaceId}/sources/test-access`,
        { path: sourcePath },
      );
      setSourceTestStatus(result.status);
    } catch (cause) {
      setError(friendlyError(cause, "No se pudo probar el acceso a la fuente."));
    } finally {
      setSourceBusy(false);
    }
  }

  async function createSource(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId || sourceTestStatus !== "CONNECTED") return;
    setSourceBusy(true);
    setError("");
    try {
      await api.post(`/workspaces/${workspaceId}/sources`, {
        name: sourceName,
        path: sourcePath,
      });
      setSources(await api.get<DocumentSource[]>(`/workspaces/${workspaceId}/sources`));
      setSourceName("");
      setSourcePath("");
      setSourceTestStatus("");
      setNotice("Fuente documental creada.");
    } catch (cause) {
      setError(friendlyError(cause, "No se pudo crear la fuente documental."));
    } finally {
      setSourceBusy(false);
    }
  }

  async function scanSource(source: DocumentSource) {
    setSourceBusy(true);
    setError("");
    try {
      await api.post(`/workspaces/${workspaceId}/sources/${source.id}/scan`);
      setSources(await api.get<DocumentSource[]>(`/workspaces/${workspaceId}/sources`));
      setNotice(`Escaneo iniciado para ${source.name}.`);
    } catch (cause) {
      setError(friendlyError(cause, "No se pudo iniciar el escaneo."));
    } finally {
      setSourceBusy(false);
    }
  }

  async function toggleSource(source: DocumentSource) {
    setSourceBusy(true);
    setError("");
    try {
      await api.patch(`/workspaces/${workspaceId}/sources/${source.id}`, {
        enabled: !source.enabled,
      });
      setSources(await api.get<DocumentSource[]>(`/workspaces/${workspaceId}/sources`));
    } catch (cause) {
      setError(friendlyError(cause, "No se pudo actualizar la fuente."));
    } finally {
      setSourceBusy(false);
    }
  }

  async function createWorkspace() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const created = await api.post<Workspace>("/workspaces", {
        code: depCode,
        name: depName,
        type: depType,
      });
      setWorkspaces((items) => [
        ...items.filter((item) => item.id !== created.id),
        created,
      ]);
      navigate(created.id, "", "Espacio creado. Ya figurás como administrador de esta dependencia.");
      if (globalAdmin)
        setAdminWorkspaces(
          await api.get<AdminWorkspace[]>("/workspaces/admin/list"),
        );
    } catch (cause) {
      setError(friendlyError(cause, "No se pudo crear el espacio documental."));
    } finally {
      setBusy(false);
    }
  }

  async function setWorkspaceActive(
    workspace: AdminWorkspace,
    active: boolean,
  ) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.patch(`/workspaces/admin/${workspace.id}/active`, { active });
      const next = await api.get<AdminWorkspace[]>("/workspaces/admin/list");
      setAdminWorkspaces(next);
      const mine = await api.get<Workspace[]>("/workspaces/mine");
      setWorkspaces(mine);
      const message = active
        ? "Espacio reactivado."
        : "Espacio desactivado. Sus miembros ya no pueden acceder.";
      if (workspaceId === workspace.id && !active) {
        navigate(mine[0]?.id ?? "", "", message);
      } else {
        setNotice(message);
      }
    } catch (cause) {
      setError(
        friendlyError(cause, "No se pudo actualizar el estado del espacio."),
      );
    } finally {
      setBusy(false);
      setPendingConfirmation(null);
    }
  }

  async function addFolder() {
    if (busy || !newFolder.trim() || !workspaceId) return;
    setBusy(true);
    setError("");
    setNewFolderError("");
    setNotice("");
    try {
      await api.post(`/workspaces/${workspaceId}/folders`, {
        name: newFolder,
        parentId: folderId || null,
        visibilityScope: effectiveNewFolderScope,
        ...(effectiveNewFolderScope === "RESTRICTED" ? { userIds: selectedRestrictedUsers } : {}),
      });
      setNewFolder("");
      setNewFolderScope(currentFolder?.effectiveVisibilityScope === "RESTRICTED" ? "INHERIT" : "DEPENDENCY_SHARED");
      setSelectedRestrictedUsers([]);
      setRestrictedCandidates([]);
      setRestrictedMemberQuery("");
      setNotice("Carpeta creada.");
      await loadLocation();
    } catch (cause) {
      setNewFolderError(friendlyError(cause, "No se pudo crear la carpeta."));
    } finally {
      setBusy(false);
    }
  }

  async function findRestrictedCandidates(event?: React.FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (restrictedMemberQuery.trim().length < 3 || !workspaceId) return;
    if (manageAccessFolderId) setAccessSearchAttempted(true);
    else setRestrictedSearchAttempted(true);
    setRestrictedCandidates([]);
    setBusy(true);
    setError("");
    try {
      setRestrictedCandidates(await api.get<MemberCandidate[]>(`/workspaces/${workspaceId}/member-candidates`, { query: { q: restrictedMemberQuery.trim() } }));
    } catch (cause) {
      setError(friendlyError(cause, "No se pudieron buscar integrantes de esta dependencia."));
    } finally {
      setBusy(false);
    }
  }

  function toggleRestrictedUser(userId: number, selected: number[], update: (next: number[]) => void) {
    update(selected.includes(userId) ? selected.filter((id) => id !== userId) : [...selected, userId]);
  }

  async function openFolderAccess(folder: Folder, trigger: HTMLButtonElement) {
    if (!workspaceId) return;
    accessDialogTriggerRef.current = trigger;
    setBusy(true);
    setError("");
    try {
      const people = await api.get<FolderAccessPerson[]>(`/workspaces/${workspaceId}/folders/${folder.id}/access`);
      setManageAccessFolderId(folder.id);
      setManagedAccessUsers(people.map((person) => person.userId));
      setManagedAccessPeople(people);
      setRestrictedCandidates([]);
      setRestrictedMemberQuery("");
      setAccessSearchAttempted(false);
    } catch (cause) {
      setError(friendlyError(cause, "No se pudo abrir la lista de personas autorizadas."));
    } finally {
      setBusy(false);
    }
  }

  async function saveFolderAccess() {
    if (!workspaceId || !manageAccessFolderId) return;
    setBusy(true);
    setError("");
    try {
      await api.patch(`/workspaces/${workspaceId}/folders/${manageAccessFolderId}/access`, {
        visibilityScope: "RESTRICTED",
        userIds: managedAccessUsers,
      });
      setNotice("La lista de personas autorizadas quedó actualizada.");
      setManageAccessFolderId("");
      setManagedAccessPeople([]);
      await refresh(workspaceId, folderId);
    } catch (cause) {
      setError(friendlyError(cause, "No se pudo actualizar el acceso."));
    } finally {
      setBusy(false);
    }
  }

  async function shareFolderWithDependency(folder: Folder) {
    if (!workspaceId || !window.confirm(`Al compartir “${folder.name}”, todos los integrantes autorizados de ${selectedWorkspace?.name ?? "la dependencia"} podrán verla. ¿Querés continuar?`)) return;
    setBusy(true);
    setError("");
    try {
      await api.patch(`/workspaces/${workspaceId}/folders/${folder.id}/access`, {
        visibilityScope: "DEPENDENCY_SHARED",
        confirmAccessChange: true,
      });
      setManageAccessFolderId("");
      setManagedAccessPeople([]);
      await refresh(workspaceId, folderId);
      setNotice("La carpeta ahora está compartida con la dependencia.");
    } catch (cause) {
      setError(friendlyError(cause, "No se pudo cambiar el acceso de la carpeta."));
    } finally {
      setBusy(false);
    }
  }

  async function renameFolder() {
    if (!workspaceId || !renamingFolderId || !renamedFolder.trim()) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.patch(
        `/workspaces/${workspaceId}/folders/${renamingFolderId}`,
        { name: renamedFolder },
      );
      setRenamingFolderId("");
      setRenamedFolder("");
      await refresh(workspaceId, folderId);
      setNotice("Nombre de carpeta actualizado.");
    } catch (cause) {
      setError(friendlyError(cause, "No se pudo renombrar la carpeta."));
    } finally {
      setBusy(false);
    }
  }

  async function deleteFolder(folder: Folder) {
    if (!workspaceId || !canEdit || !folderDeleteReason.trim()) return;
    if (folder._count.documents || folder._count.children) {
      setError("Sólo se pueden eliminar carpetas vacías y sin subcarpetas.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.delete(`/workspaces/${workspaceId}/folders/${folder.id}`, {
        body: JSON.stringify({ reason: folderDeleteReason.trim() }),
      });
      setDeletingFolderId("");
      setFolderDeleteReason("");
      await refresh(workspaceId, folderId);
      setNotice("Carpeta vacía eliminada.");
    } catch (cause) {
      setError(friendlyError(cause, "No se pudo eliminar la carpeta."));
    } finally {
      setBusy(false);
    }
  }

  function updateUploadRow(id: string, patch: Partial<UploadRow>) {
    setUploadRows((rows) =>
      rows.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
  }

  async function uploadFiles(files: FileList | File[]) {
    if (!files.length || !workspaceId || !canEdit || uploading || changingLocation) return;
    const selected = Array.from(files);
    const rows: UploadRow[] = selected.map((file, index) => {
      const name = file.name.toLowerCase();
      const supported = [".pdf", ".txt", ".rtf", ".doc", ".docx", ".odt"].some((extension) => name.endsWith(extension));
      return {
        id: `${Date.now()}-${index}-${Math.random().toString(16).slice(2)}`,
        name: file.name,
        size: file.size,
        status: !supported
          ? "Formato no admitido"
          : file.size > MAX_FILE_BYTES
            ? "Supera 20 MB"
            : "En espera",
        message: !supported
          ? "Elegí un archivo PDF, TXT, RTF, DOC, DOCX u ODT válido."
          : file.size > MAX_FILE_BYTES
            ? "El límite por archivo es 20 MB."
            : undefined,
      };
    });
    if (rows.length > 20) {
      rows.slice(20).forEach((row) => {
        row.status = "Fuera del límite";
        row.message = "Podés cargar hasta 20 archivos por tanda.";
      });
    }
    setUploadRows(rows);
    const batchRows = new Map(rows.map((row) => [row.id, { ...row }]));
    const updateBatchRow = (id: string, patch: Partial<UploadRow>) => {
      updateUploadRow(id, patch);
      const row = batchRows.get(id);
      if (row) Object.assign(row, patch);
    };
    setUploading(true);
    setError("");
    setNotice("");
    let finished = 0;
    for (let index = 0; index < Math.min(selected.length, 20); index += 1) {
      const file = selected[index];
      const row = rows[index];
      if (row.message) continue;
      updateBatchRow(row.id, { status: "Subiendo y procesando…" });
      const form = new FormData();
      form.append("files", file);
      try {
        const response = await api.post<{
          results: Array<{
            status: string;
            duplicate: boolean;
            nameCollision?: boolean;
            message?: string;
          }>;
        }>(
          `/workspaces/${workspaceId}/documents/upload${folderId ? `?folderId=${encodeURIComponent(folderId)}` : ""}`,
          form,
        );
        const result = response.results[0];
        if (!result || result.status === "ERROR") {
          updateBatchRow(row.id, {
            status: "Error",
            message: result?.message || "El documento no pudo procesarse.",
          });
        } else if (result.duplicate) {
          updateBatchRow(row.id, {
            status: "Ya estaba cargado",
            message: "Este archivo ya existe en esta carpeta; no se agregó otra copia.",
          });
        } else {
          updateBatchRow(row.id, {
            status: result.status === "OCR_REQUIRED"
              ? "Documento guardado"
              : result.status === "OCR_PROCESSING" && !result.nameCollision
                ? "Procesando documento…"
                : "Listo para buscar",
            message: uploadMessage(result, "El documento ya se puede abrir. La búsqueda se actualizará cuando termine el procesamiento."),
          });
        }
      } catch (cause) {
        updateBatchRow(row.id, {
          status: "Error",
          message: friendlyError(cause, "No se pudo procesar este documento."),
        });
      }
      finished += 1;
    }
    let refreshWarning = "";
    try {
      await refresh(workspaceId, folderId);
    } catch {
      refreshWarning = "No se pudo actualizar la lista. Revisá el resultado de cada archivo y recargá la página antes de repetir la carga.";
    } finally {
      setUploading(false);
    }
    const finishedRows = Array.from(batchRows.values());
    const errors = finishedRows.filter(
      (row) => row.status === "Error",
    ).length;
    const duplicates = finishedRows.filter(
      (row) => row.status === "Ya estaba cargado",
    ).length;
    const summary = [`${countLabel(finished, "archivo procesado", "archivos procesados")}.`];
    if (duplicates) {
      summary.push(`${duplicates} ${duplicates === 1 ? "ya existía" : "ya existían"} en este espacio.`);
    }
    if (errors) {
      summary.push(`${errors} ${errors === 1 ? "requiere" : "requieren"} atención.`);
      if (errors < finished) summary.push("La carga de los demás archivos continuó.");
    }
    const skipped = finishedRows.length - finished;
    if (skipped) summary.push(`${countLabel(skipped, "archivo no enviado", "archivos no enviados")}.`);
    const message = summary.join(" ");
    setNotice(errors || skipped ? { warning: message } : message);
    if (refreshWarning) setError(refreshWarning);
  }

  function selectWorkspaceFolder(files: File[]) {
    const selection = inspectWorkspaceFolderFiles(files);
    setFolderImportId(
      `folder-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`,
    );
    setFolderSelection(selection);
    setFolderImportRows(
      selection.files.map((entry, index) => ({
        ...entry,
        id: `${Date.now()}-${index}-${Math.random().toString(16).slice(2)}`,
        status: "Pendiente de confirmación",
      })),
    );
    setFolderImportCancelPending(false);
    setNotice("");
    setError("");
  }

  function updateFolderImportRow(
    id: string,
    patch: Partial<WorkspaceFolderUploadRow>,
  ) {
    setFolderImportRows((rows) =>
      rows.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
  }

  async function uploadWorkspaceFolderRows(
    requestedRows: WorkspaceFolderUploadRow[],
  ) {
    if (!workspaceId || !canEdit || !requestedRows.length || uploading) return;

    const rows = requestedRows.map((row) => ({
      ...row,
      status: "En espera",
      message: undefined,
    }));
    const outcomes = new Map(folderImportRows.map((row) => [row.id, { ...row }]));
    for (const row of rows) outcomes.set(row.id, { ...row });
    const updateOutcome = (
      id: string,
      patch: Partial<WorkspaceFolderUploadRow>,
    ) => {
      const current = outcomes.get(id);
      if (current) Object.assign(current, patch);
      updateFolderImportRow(id, patch);
    };

    folderImportCancelRef.current = false;
    setFolderImportCancelPending(false);
    setFolderImportRunning(true);
    setUploading(true);
    setError("");
    setNotice("");
    setFolderImportRows((current) =>
      current.map((row) =>
        rows.some((requested) => requested.id === row.id)
          ? { ...row, status: "En espera", message: undefined }
          : row,
      ),
    );

    const policy = normalizeDocumentUploadPolicy(
      await api.get("/workspaces/upload-policy").catch(() => null),
    );
    const folderIds = new Map<string, string>();
    for (const folder of folders) {
      folderIds.set(
        workspaceFolderLookupKey(folder.parentId, folder.name),
        folder.id,
      );
    }
    const folderRequests = new Map<string, Promise<string>>();
    const ensureFolder = (parentId: string | null, name: string) => {
      const key = workspaceFolderLookupKey(parentId, name);
      const existing = folderIds.get(key);
      if (existing) return Promise.resolve(existing);
      const pending = folderRequests.get(key);
      if (pending) return pending;

      const request = api
        .post<{ id: string }>(`/workspaces/${workspaceId}/folders`, {
          name,
          parentId,
          folderImportId,
        })
        .then((created) => {
          folderIds.set(key, created.id);
          return created.id;
        });
      folderRequests.set(key, request);
      return request;
    };

    let nextIndex = 0;
    const worker = async () => {
      while (!folderImportCancelRef.current) {
        const index = nextIndex;
        nextIndex += 1;
        if (index >= rows.length) return;
        const row = rows[index];
        if (row.file.size > Math.min(policy.maxFileBytes, policy.maxBatchBytes)) {
          updateOutcome(row.id, { status: "Error", message: "El archivo supera el tamaño permitido por el servidor." });
          continue;
        }
        updateOutcome(row.id, { status: "Preparando carpeta…" });

        try {
          let destinationFolderId: string | null = folderId || null;
          for (const segment of row.folderSegments) {
            if (folderImportCancelRef.current) {
              updateOutcome(row.id, {
                status: "No enviado",
                message: "Se canceló antes de enviar el archivo.",
              });
              break;
            }
            destinationFolderId = await ensureFolder(
              destinationFolderId,
              segment,
            );
          }
          if (folderImportCancelRef.current) {
            const outcome = outcomes.get(row.id);
            if (outcome?.status !== "No enviado")
              updateOutcome(row.id, {
                status: "No enviado",
                message: "Se canceló antes de enviar el archivo.",
              });
            continue;
          }

          updateOutcome(row.id, { status: "Subiendo y procesando…" });
          const form = new FormData();
          form.append("files", row.file, row.file.name);
          form.append("folderImportId", folderImportId);
          const endpoint = `/workspaces/${workspaceId}/documents/upload${destinationFolderId ? `?folderId=${encodeURIComponent(destinationFolderId)}` : ""}`;
          const send = () => {
          return api.post<{
            results: Array<{
              status: string;
              duplicate: boolean;
              nameCollision?: boolean;
              message?: string;
            }>;
          }>(endpoint, form);
          };
          let response;
          for (let attempt = 0; ; attempt += 1) {
            try {
              response = await send();
              break;
            } catch (cause) {
              const delay = cause instanceof ApiError ? documentUploadRetryDelay(cause.status, cause.retryAfter) : null;
              if (attempt >= 2 || delay === null) throw cause;
              updateOutcome(row.id, { status: "En espera", message: "El servidor pidió esperar antes de reintentar." });
              if (!(await waitForDocumentUploadRetry(delay, () => folderImportCancelRef.current))) break;
              updateOutcome(row.id, { status: "Subiendo y procesando…" });
            }
          }
          if (!response) {
            updateOutcome(row.id, { status: "No enviado", message: "Se canceló durante la espera para reintentar." });
            continue;
          }
          const result = response.results[0];
          if (!result || result.status === "ERROR") {
            updateOutcome(row.id, {
              status: "Error",
              message: result?.message || "El documento no pudo procesarse.",
            });
          } else if (result.duplicate) {
            updateOutcome(row.id, {
              status: "Ya estaba cargado",
              message:
                "El mismo contenido ya existe en esta carpeta; no se movió ni reemplazó.",
            });
          } else {
            updateOutcome(row.id, {
              status: "Completado",
              message: uploadMessage(result, "El documento quedó guardado y sigue el procesamiento habitual."),
            });
          }
        } catch (cause) {
          updateOutcome(row.id, {
            status: "Error",
            message: friendlyError(
              cause,
              "No se pudo preparar o procesar este archivo. Podés reintentar sólo los fallidos.",
            ),
          });
        }
      }
    };

    try {
      await Promise.all(
        Array.from({ length: Math.min(policy.concurrency, rows.length) }, () => worker()),
      );
      if (folderImportCancelRef.current) {
        for (const row of rows) {
          if (outcomes.get(row.id)?.status === "En espera")
            updateOutcome(row.id, {
              status: "No enviado",
              message: "Se canceló antes de enviar el archivo.",
            });
        }
      }
      await refresh(workspaceId, folderId);
    } catch (cause) {
      setError(
        friendlyError(cause, "La carpeta se procesó, pero no se pudo actualizar la vista."),
      );
    } finally {
      setFolderImportRunning(false);
      setFolderImportCancelPending(false);
    }

    const finalRows = Array.from(outcomes.values()).filter((row) =>
      folderImportRows.some((selected) => selected.id === row.id),
    );
    const added = finalRows.filter((row) => row.status === "Completado").length;
    const failures = finalRows.filter((row) => row.status === "Error").length;
    const notSent = finalRows.filter((row) => row.status === "No enviado").length;
    const duplicates = finalRows.filter(
      (row) => row.status === "Ya estaba cargado",
    ).length;
    const runRows = rows
      .map((row) => outcomes.get(row.id))
      .filter((row): row is WorkspaceFolderUploadRow => Boolean(row));
    const attemptedFiles = runRows.filter((row) =>
      ["Completado", "Ya estaba cargado", "Error"].includes(row.status),
    ).length;
    try {
      await api.post(`/workspaces/${workspaceId}/folder-uploads/summary`, {
        folderImportId,
        rootFolderCount: folderSelection?.rootFolders.length ?? 0,
        rootFolderNames: folderSelection?.rootFolders ?? [],
        folderCount: folderSelection?.folderCount ?? 0,
        totalFiles: folderSelection
          ? folderSelection.files.length +
            folderSelection.omitted.length +
            folderSelection.errors.length
          : folderImportRows.length,
        eligibleFiles: folderSelection?.files.length ?? folderImportRows.length,
        omittedFiles: folderSelection?.omitted.length ?? 0,
        preflightErrorFiles: folderSelection?.errors.length ?? 0,
        attemptedFiles,
        addedFiles: runRows.filter((row) => row.status === "Completado").length,
        duplicateFiles: runRows.filter((row) => row.status === "Ya estaba cargado")
          .length,
        failedFiles: runRows.filter((row) => row.status === "Error").length,
        notSentFiles: runRows.filter((row) => row.status === "No enviado").length,
      });
    } catch {
      setError(
        "No pudimos guardar el resumen de auditoría. La actividad individual que ya se completó sigue registrada; avisá a la administración para revisar el resumen.",
      );
    }
    setUploading(false);
    const summary = [
      countLabel(finalRows.length, "archivo admitido", "archivos admitidos"),
      countLabel(added, "incorporado"),
      countLabel(duplicates, "duplicado omitido", "duplicados omitidos"),
      `${failures} con error`,
    ];
    if (notSent) summary.push(countLabel(notSent, "no enviado", "no enviados"));
    const message = summary.join(" · ") + ".";
    setNotice(failures || notSent ? { warning: message } : message);
  }

  function cancelRemainingFolderUploads() {
    folderImportCancelRef.current = true;
    setFolderImportCancelPending(true);
  }

  const runSearch = useCallback(
    async (nextPage = 1) => {
      if (!query.trim() || !workspaceId) return;
      setBusy(true);
      setError("");
      setNotice("");
      setPageNumber(nextPage);
      const scope =
        searchFolderMode === "CURRENT" ? folderId || "ROOT" : undefined;
      try {
        const [textResults, filenameResults] = await Promise.all([
          api.get<SearchPage>(`/workspaces/${workspaceId}/search`, {
            query: { q: query, page: nextPage, pageSize: 20, folderId: scope },
          }),
          query.trim().length >= 2
            ? api.get<NameSearch>(`/workspaces/${workspaceId}/search/names`, {
                query: { q: query, page: 1, pageSize: 20, folderId: scope },
              })
            : Promise.resolve(null),
        ]);
        setSearchPage(textResults);
        setNameSearch(filenameResults);
      } catch (cause) {
        setError(
          friendlyError(
            cause,
            "No se pudo completar la búsqueda en este espacio.",
          ),
        );
      } finally {
        setBusy(false);
      }
    },
    [folderId, query, searchFolderMode, workspaceId],
  );

  useEffect(() => {
    if (!restoreSearch.current || loading || !workspaceId || !query.trim()) return;
    restoreSearch.current = false;
    // Restores the URL-backed search after the workspace list has loaded.
    void runSearch(pageNumber);
  }, [loading, pageNumber, query, runSearch, workspaceId]);

  async function findMemberCandidates(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (memberQuery.trim().length < 3 || !workspaceId) return;
    setBusy(true);
    setError("");
    setMemberCandidates([]);
    try {
      setMemberCandidates(
        await api.get<MemberCandidate[]>(
          `/workspaces/${workspaceId}/membership-candidates`,
          { query: { q: memberQuery.trim() } },
        ),
      );
    } catch (cause) {
      setError(friendlyError(cause, "No se pudieron buscar usuarios activos."));
    } finally {
      setBusy(false);
    }
  }

  async function saveMember(
    userId: number,
    role: WorkspaceRole,
    active = true,
  ) {
    if (!workspaceId) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.post(`/workspaces/${workspaceId}/members`, {
        userId,
        role,
        active,
      });
      await refresh(workspaceId, folderId);
      setMemberCandidates([]);
      setMemberQuery("");
      setNotice(
        active
          ? "Membresía guardada."
          : "La persona ya no tiene acceso a este espacio.",
      );
    } catch (cause) {
      setError(friendlyError(cause, "No se pudo actualizar la membresía."));
    } finally {
      setBusy(false);
      setPendingConfirmation(null);
    }
  }

  async function moveDocument(documentId: string, trigger: HTMLButtonElement) {
    if (!workspaceId) return;
    const document = documents.find((item) => item.documentId === documentId);
    const destinationId = documentMoveTargets[documentId] ?? "";
    const destination = folders.find((folder) => folder.id === destinationId);
    const currentScope = document?.visibilityLabel ?? document?.folder?.visibilityLabel ?? "Compartido";
    const nextScope = destination?.visibilityLabel ?? "Compartido";
    const changesRestrictedAudience = destinationId !== (document?.folder?.id ?? "") &&
      (currentScope === "Restringido" || nextScope === "Restringido");
    const changesAccess = currentScope !== nextScope || changesRestrictedAudience;
    if (changesAccess) {
      const consequence = nextScope === "Compartido"
        ? `Al mover este documento, todos los integrantes autorizados de ${selectedWorkspace?.name ?? "la dependencia"} podrán verlo.`
        : `Después de moverlo, sólo podrán verlo las personas autorizadas para la carpeta “${destination?.name ?? "Restringida"}” y quienes administran la dependencia.`;
      rememberTrigger(trigger);
      setPendingMoveConfirmation({ kind: "FOLDER_MOVE", documentId, destinationId, consequence });
      return;
    }
    await executeDocumentMove(documentId, destinationId, false);
  }

  async function executeDocumentMove(documentId: string, destinationId: string, confirmVisibilityChange: boolean) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.patch(
        `/workspaces/${workspaceId}/documents/${documentId}/folder`,
        { folderId: destinationId || null, ...(confirmVisibilityChange ? { confirmVisibilityChange: true } : {}) },
      );
      await refresh(workspaceId, folderId);
      setNotice("Documento movido.");
    } catch (cause) {
      setError(friendlyError(cause, "No se pudo mover el documento."));
    } finally {
      setBusy(false);
      if (confirmVisibilityChange) setPendingMoveConfirmation(null);
    }
  }

  async function confirmDocumentMove() {
    if (!pendingMoveConfirmation) return;
    if (pendingMoveConfirmation.kind === "FOLDER_MOVE") {
      await executeDocumentMove(
        pendingMoveConfirmation.documentId,
        pendingMoveConfirmation.destinationId,
        true,
      );
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.patch(`/workspaces/${workspaceId}/documents/${pendingMoveConfirmation.documentId}/personal`, {
        confirmAccessChange: true,
      });
      await refresh(workspaceId, folderId);
      setNotice("El documento quedó en Mis documentos. Sólo vos podés verlo.");
      setPendingMoveConfirmation(null);
    } catch (cause) {
      setError(friendlyError(cause, "No se pudo mover el documento a Mis documentos."));
    } finally {
      setBusy(false);
    }
  }

  function makeDocumentPersonal(documentId: string, trigger: HTMLButtonElement) {
    const document = documents.find((item) => item.documentId === documentId);
    if (!document?.canMakePersonal) return;
    rememberTrigger(trigger);
    setPendingMoveConfirmation({
      kind: "MAKE_PERSONAL",
      documentId,
      consequence: "Después de moverlo, sólo vos podrás verlo.",
    });
  }

  const currentFolderAncestors = useMemo(() => {
    if (!folderId) return [];
    const byId = new Map(folders.map((folder) => [folder.id, folder]));
    const ancestors: Folder[] = [];
    let current = byId.get(folderId);
    while (current && ancestors.length <= folders.length) {
      ancestors.unshift(current);
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    return ancestors;
  }, [folderId, folders]);

  return (
    <div className={styles.page}>
      <PageHeader
        title="Mi Sala / Juzgado"
        description="Buscá documentos compartidos de las dependencias a las que tenés acceso. La visibilidad depende de las autorizaciones de cada carpeta."
      />
      {(error || directoryError) && (
        <p role="alert" className={styles.inlineError}>
          {error || directoryError}
        </p>
      )}
      {notice && (
        <p role="status" className={typeof notice === "string" ? styles.inlineSuccess : styles.inlineError}>
          {typeof notice === "string" ? notice : notice.warning}
        </p>
      )}

      {loading ? (
        <Card>
          <p className={styles.muted}>Cargando tus documentos…</p>
        </Card>
      ) : workspaces.length > 0 ? (
        <>
          <Card>
            <div className={styles.workspaceHeader}>
              <div className={styles.workspaceIdentity}>
                {selectedWorkspace ? (
                  <span className={styles.dependencyBadge} aria-hidden="true">
                    {dependencyBadgeCode(selectedWorkspace)}
                  </span>
                ) : null}
                <div>
                  <p className={styles.eyebrow}>Documentos de la dependencia</p>
                  <h2>{selectedWorkspace?.name ?? "Cargando espacio…"}</h2>
                  <p className={styles.muted}>
                    {selectedWorkspace
                      ? `${typeLabel(selectedWorkspace.type)} · Documentos compartidos con las personas autorizadas.`
                      : "Los documentos compartidos se muestran según el acceso de tu cuenta."}
                  </p>
                </div>
              </div>
              {selectedWorkspace && (
                <span className={styles.roleBadge}>
                  Tu acceso: {roleLabel(selectedWorkspace.role)}
                </span>
              )}
            </div>
            {workspaces.length > 1 && (
              <div className={styles.toolbar}>
                <label>
                  Dependencia activa
                  <select
                    aria-label="Dependencia"
                    value={workspaceId}
                    disabled={locationLocked}
                    onChange={(event) => openLocation(event.target.value)}
                  >
                    {workspaces.map((workspace) => (
                      <option key={workspace.id} value={workspace.id}>
                        {workspace.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            {workspaces.length === 1 && (
              <p className={styles.muted}>
                Tu dependencia se abrió automáticamente.
              </p>
            )}
            <nav aria-label="Ruta de carpetas" className={styles.breadcrumb}>
              <button type="button" disabled={locationLocked} onClick={() => openLocation(workspaceId)}>
                Documentos compartidos
              </button>
              <span>›</span>
              <span>{selectedWorkspace?.name}</span>
              {currentFolderAncestors.map((folder) => (
                <span key={folder.id} className={styles.breadcrumb}>
                  <span>›</span>
                  <button
                    type="button"
                    disabled={locationLocked}
                    onClick={() => openLocation(workspaceId, folder.id)}
                    aria-current={folder.id === folderId ? "page" : undefined}
                  >
                    {folder.name}
                  </button>
                </span>
              ))}
            </nav>
          </Card>

          {changingLocation || contentState === "pending" ? (
            <Card><p className={styles.muted} role="status">Cargando carpetas y documentos…</p></Card>
          ) : contentState === "failed" ? (
            <Card>
              <div className={styles.toolbar}>
                <button type="button" className={styles.primaryButton} onClick={() => {
                  setError("");
                  setContentState("pending");
                  void loadLocation();
                }}>Reintentar</button>
              </div>
            </Card>
          ) : (
          <>
          <Card className={styles.searchCard}>
            <div>
              <p className={styles.eyebrow}>Buscar documentos</p>
              <h2>Encontrá documentos de {selectedWorkspace?.name ?? "la dependencia"}</h2>
              <p className={styles.scopeText}>
                Buscando en: {selectedWorkspace?.name}
                {searchFolderMode === "CURRENT"
                  ? ` · ${folderPath(folderId, folders)}`
                  : " · todas las carpetas"}
              </p>
            </div>
            <form
              className={styles.searchForm}
              onSubmit={(event) => {
                event.preventDefault();
                void runSearch(1);
              }}
            >
              <input
                className={styles.searchInput}
                aria-label="Buscar documentos de la dependencia"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  clearSearch();
                }}
                placeholder="Palabra, frase o nombre de archivo…"
              />
              <button
                className={styles.primaryButton}
                disabled={busy || !query.trim()}
              >
                {busy ? "Buscando…" : "Buscar"}
              </button>
            </form>
            <div className={styles.toolbar}>
              <label>
                Alcance de carpeta
                <select
                  aria-label="Alcance de carpeta para la búsqueda"
                  value={searchFolderMode}
                  onChange={(event) =>
                    setSearchFolderMode(event.target.value as "ALL" | "CURRENT")
                  }
                >
                  <option value="ALL">Todas las carpetas</option>
                  <option value="CURRENT">
                    Esta carpeta: {folderPath(folderId, folders)}
                  </option>
                </select>
              </label>
              {searchPage && (
                <p className={styles.muted}>
                  {searchPage.totalExact === false
                    ? `${countLabel(searchPage.total, "resultado")} en la ventana analizada (total parcial)`
                    : `${countLabel(searchPage.total, "resultado")} por contenido`}
                  {searchPage.partial ? " · búsqueda parcial" : ""}
                </p>
              )}
            </div>
            {searchPage &&
              searchPage.results.length === 0 &&
              (!nameSearch || nameSearch.results.length === 0) && (
                <p className={styles.emptyState}>
                  No encontramos resultados. Probá otros
                  términos o elegí todas las carpetas.
                </p>
              )}
            {searchPage?.results.length ? (
              <div
                className={styles.resultList}
                aria-label="Resultados por contenido"
              >
                {searchPage.results.map((result) => {
                  const page = Number(result.metadata.pageNumber || 1);
                  const filename = String(
                    result.metadata.filename || result.title || "Documento",
                  );
                  const viewerHref = `/spaces/${workspaceId}/documents/${result.sourceId}?q=${encodeURIComponent(query)}&page=${page}&workspaceId=${encodeURIComponent(workspaceId)}&workspaceName=${encodeURIComponent(selectedWorkspace?.name ?? "")}&folderId=${encodeURIComponent(folderId)}&searchFolderMode=${searchFolderMode}&searchPage=${pageNumber}`;
                  return (
                    <article className={styles.resultCard} key={result.id}>
                      <h3>
                        <Link href={viewerHref}>{filename}</Link>
                      </h3>
                      {result.snippet && (
                        <p className={styles.snippet}>
                          {highlightedSnippet(result.snippet, query)}
                        </p>
                      )}
                      <div className={styles.resultMeta}>
                        <span>Página {page}</span>
                        {typeof result.metadata.sourceName === "string" &&
                          result.metadata.sourceName && (
                            <span>Carpeta compartida: {result.metadata.sourceName}</span>
                          )}
                        <span>
                          Carpeta:{" "}
                          {folderPath(
                            typeof result.metadata.folderId === "string"
                              ? result.metadata.folderId
                              : null,
                            folders,
                          )}
                        </span>
                        {result.metadata.uploadedAt && (
                          <span>
                            Subido{" "}
                            {formatDate(String(result.metadata.uploadedAt))}
                          </span>
                        )}
                        {result.metadata.status && (
                          <span>
                            {statusLabel(String(result.metadata.status))}
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : null}
            {nameSearch && nameSearch.total > 0 && (
              <section>
                <h3>Coincidencias por nombre ({nameSearch.total})</h3>
                <p className={styles.muted}>
                  Encontramos estos archivos por su nombre. Se muestran aparte
                  de la búsqueda por contenido.
                </p>
                <div className={styles.resultList}>
                  {nameSearch.results.map((result) => (
                    <article
                      className={styles.resultCard}
                      key={result.documentId}
                    >
                      <h3>
                        <Link
                          href={`/spaces/${workspaceId}/documents/${result.documentId}?page=1&workspaceId=${encodeURIComponent(workspaceId)}&workspaceName=${encodeURIComponent(selectedWorkspace?.name ?? "")}&folderId=${encodeURIComponent(folderId)}&searchFolderMode=${searchFolderMode}&searchPage=${pageNumber}`}
                        >
                          {result.filename}
                        </Link>
                      </h3>
                      <div className={styles.resultMeta}>
                        <span>
                          Carpeta:{" "}
                          {result.folder?.name ?? "Todos los documentos"}
                        </span>
                        <span>Subido {formatDate(result.uploadedAt)}</span>
                        <span>{statusLabel(result.status)}</span>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}
            {searchPage && (searchPage.page > 1 || searchPage.hasMore) && (
              <div className={styles.pagination}>
                <button
                  disabled={busy || searchPage.page <= 1}
                  onClick={() => void runSearch(searchPage.page - 1)}
                >
                  Anterior
                </button>
                <span>Página {searchPage.page}</span>
                <button
                  disabled={busy || !searchPage.hasMore}
                  onClick={() => void runSearch(searchPage.page + 1)}
                >
                  Siguiente
                </button>
              </div>
            )}
          </Card>

          {canEdit && (
            <Card>
              <div>
                <p className={styles.eyebrow}>Carga documental</p>
                <h2>Subir documentos</h2>
                <p className={styles.muted}>
                  Hasta 20 archivos por tanda y 20 MiB por archivo. DOC legado
                  se procesa localmente sin abrir Word ni ejecutar macros; cada
                  archivo informa su propio resultado.
                </p>
                <p className={styles.emptyState}>
                  <strong>Destino:</strong> {selectedWorkspace?.name}
                  {folderId ? ` › ${folderPath(folderId, folders)}` : " › Documentos compartidos"}
                  <br />
                  <strong>Acceso:</strong> {currentFolder?.effectiveVisibilityScope === "RESTRICTED"
                    ? `Restringido. Personas seleccionadas: ${currentFolder.authorizedCount ?? 0}; quien creó la carpeta y quienes administran también pueden verla`
                    : `Compartido con las personas autorizadas de ${selectedWorkspace?.name ?? "la dependencia"}`}.
                </p>
              </div>
              <div
                className={`${styles.uploadZone} ${dragActive ? styles.uploadZoneActive : ""}`}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={(event) => {
                  event.preventDefault();
                  setDragActive(false);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragActive(false);
                  void uploadFiles(event.dataTransfer.files);
                }}
              >
                <strong>
                  {dragActive
                    ? "Soltá los archivos para agregarlos a la tanda"
                    : "Arrastrá los documentos PDF, TXT, RTF, DOC, DOCX u ODT hasta acá"}
                </strong>
                <span className={styles.muted}>
                  Los archivos se procesan de a uno; un error no detiene los
                  demás.
                </span>
                <label className={styles.uploadLabel}>
                  Seleccionar archivos
                  <input
                    className={styles.uploadInput}
                    type="file"
                    accept="application/pdf,.pdf,text/plain,.txt,application/rtf,.rtf,application/msword,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.docx,application/vnd.oasis.opendocument.text,.odt"
                    multiple
                    disabled={uploading}
                    aria-label="Seleccionar documentos PDF, TXT, RTF, DOC, DOCX u ODT"
                    onChange={(event) => {
                      if (event.currentTarget.files)
                        void uploadFiles(event.currentTarget.files);
                      event.currentTarget.value = "";
                    }}
                  />
                </label>
              </div>
              <div className={styles.folderUploadPanel}>
                <div>
                  <h3>Subir carpeta completa</h3>
                  <p className={styles.muted}>
                    Elegí una carpeta para conservar sus subcarpetas dentro de
                    esta dependencia. Primero vas a revisar el contenido; la
                    carga no empieza hasta que la confirmes.
                  </p>
                </div>
                <label className={styles.uploadLabel}>
                  Seleccionar carpeta
                  <input
                    ref={(element) => {
                      element?.setAttribute("webkitdirectory", "");
                    }}
                    className={styles.uploadInput}
                    type="file"
                    multiple
                    disabled={uploading || !directoryPickerSupported}
                    aria-label="Seleccionar una carpeta de la dependencia"
                    onChange={(event) => {
                      selectWorkspaceFolder(
                        Array.from(event.currentTarget.files ?? []),
                      );
                      event.currentTarget.value = "";
                    }}
                  />
                </label>
                {!directoryPickerSupported ? (
                  <p className={styles.inlineError} role="status">
                    Este navegador no permite seleccionar carpetas. Podés seguir
                    usando la carga de archivos individuales.
                  </p>
                ) : null}
                {folderSelection ? (
                  <>
                    <p className={styles.folderUploadSummary} role="status">
                      <strong>
                        {folderSelection.rootFolders.length === 1
                          ? `Carpeta: ${folderSelection.rootFolders[0]}`
                          : `${folderSelection.rootFolders.length} carpetas raíz`}
                      </strong>
                      <br />
                      {countLabel(folderSelection.folderCount, "carpeta")} ·{" "}
                      {countLabel(folderSelection.files.length, "archivo admitido", "archivos admitidos")} ·{" "}
                      {countLabel(folderSelection.omitted.length, "omitido")} ·{" "}
                      {folderSelection.errors.length} con error previo ·{" "}
                      {formatBytes(folderSelection.totalBytes)}
                    </p>
                    <p className={styles.muted}>
                      Las carpetas existentes se reutilizan. Si un archivo con
                      el mismo contenido ya está en esta dependencia, se omite
                      sin moverlo ni reemplazarlo. Cada carpeta y documento
                      conserva la auditoría habitual.
                    </p>
                    {folderSelection.omitted.length ? (
                      <details className={styles.folderUploadDetails}>
                        <summary>
                          Ver omitidos ({folderSelection.omitted.length})
                        </summary>
                        <ul>
                          {folderSelection.omitted.slice(0, 50).map((item, index) => (
                            <li key={`${item.name}-${index}`}>
                              <span>{item.name}</span>
                              <small>{item.reason}</small>
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : null}
                    {folderSelection.errors.length ? (
                      <details className={styles.folderUploadDetails}>
                        <summary>
                          Ver archivos que requieren atención ({folderSelection.errors.length})
                        </summary>
                        <ul>
                          {folderSelection.errors.slice(0, 50).map((item, index) => (
                            <li key={`${item.name}-${index}`}>
                              <span>{item.name}</span>
                              <small>{item.reason}</small>
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : null}
                    {folderImportRows.length ? (
                      <div className={styles.folderUploadActions}>
                        {folderImportRunning ? (
                          <button
                            type="button"
                            className={styles.dangerButton}
                            onClick={cancelRemainingFolderUploads}
                            disabled={folderImportCancelPending}
                          >
                            {folderImportCancelPending
                              ? "Cancelando archivos pendientes…"
                              : "Cancelar archivos pendientes"}
                          </button>
                        ) : folderImportRows.every(
                            (row) => row.status === "Pendiente de confirmación",
                          ) ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setFolderSelection(null);
                                setFolderImportRows([]);
                                setNotice("");
                              }}
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              className={styles.primaryButton}
                              disabled={!folderImportRows.length || uploading}
                              onClick={() =>
                                void uploadWorkspaceFolderRows(folderImportRows)
                              }
                            >
                              Subir carpeta
                            </button>
                          </>
                        ) : (
                          <>
                            {folderImportRows.some((row) => row.status === "Error") ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void uploadWorkspaceFolderRows(
                                    folderImportRows.filter(
                                      (row) => row.status === "Error",
                                    ),
                                  )
                                }
                                disabled={uploading}
                              >
                                Reintentar sólo fallidos
                              </button>
                            ) : null}
                            {folderImportRows.some(
                              (row) => row.status === "No enviado",
                            ) ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void uploadWorkspaceFolderRows(
                                    folderImportRows.filter(
                                      (row) => row.status === "No enviado",
                                    ),
                                  )
                                }
                                disabled={uploading}
                              >
                                Reanudar no enviados
                              </button>
                            ) : null}
                          </>
                        )}
                      </div>
                    ) : null}
                    {folderImportRows.some(
                      (row) => row.status !== "Pendiente de confirmación",
                    ) ? (
                      <div className={styles.folderUploadProgress} aria-live="polite">
                        {(() => {
                          const processed = folderImportRows.filter((row) =>
                            [
                              "Completado",
                              "Ya estaba cargado",
                              "Error",
                            ].includes(row.status),
                          ).length;
                          const failed = folderImportRows.filter(
                            (row) => row.status === "Error",
                          ).length;
                          return (
                            <>
                              <progress
                                max={Math.max(1, folderImportRows.length)}
                                value={processed}
                                aria-label="Progreso de carga de carpeta"
                              />
                              <span>
                                {processed} de {countLabel(folderImportRows.length, "archivo procesado", "archivos procesados")} ·{" "}
                                {countLabel(failed, "fallido")}
                              </span>
                            </>
                          );
                        })()}
                      </div>
                    ) : null}
                    {!folderImportRunning && (folderSelection.errors.length > 0 || folderSelection.omitted.length > 0 || folderImportRows.some((row) => row.status === "Error" || row.status === "No enviado")) ? (
                      <button type="button" className={styles.issuesButton} onClick={() => downloadUploadIssues([
                        ...folderSelection.errors.map((item) => ({ name: item.name, status: "Error previo", reason: item.reason })),
                        ...folderSelection.omitted.map((item) => ({ name: item.name, status: "Omitido", reason: item.reason })),
                        ...folderImportRows.filter((row) => row.status === "Error" || row.status === "No enviado").map((row) => ({ name: row.displayPath, status: row.status, reason: row.message ?? "Pendiente de revisión" })),
                      ])}>Descargar informe de archivos pendientes</button>
                    ) : null}
                    {folderImportRows.length ? (
                      <div className={styles.uploadQueue} aria-live="polite">
                        {folderImportRows.slice(0, 100).map((row) => (
                          <div className={styles.fileLine} key={row.id}>
                            <div>
                              <span className={styles.fileName}>
                                {row.displayPath}
                              </span>
                              <div className={styles.fileStatus}>
                                {formatBytes(row.file.size)} · {row.status}
                                {row.message ? ` · ${row.message}` : ""}
                              </div>
                            </div>
                          </div>
                        ))}
                        {folderImportRows.length > 100 ? (
                          <p className={styles.muted}>
                            Se muestran los primeros 100 archivos; el resumen
                            incluye el total completo.
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </>
                ) : null}
              </div>
              {uploadRows.length > 0 && (
                <div className={styles.uploadQueue} aria-live="polite">
                  {uploadRows.map((row) => (
                    <div className={styles.fileLine} key={row.id}>
                      <div>
                        <span className={styles.fileName}>{row.name}</span>
                        <div className={styles.fileStatus}>
                          {formatBytes(row.size)} · {row.status}
                          {row.message ? ` · ${row.message}` : ""}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          <Card>
            <div className={styles.workspaceHeader}>
              <div>
                <p className={styles.eyebrow}>Organización</p>
                <h2>Carpetas y documentos</h2>
                <p className={styles.muted}>
                  Podés consultar la raíz sin crear carpetas. Los movimientos
                  quedan dentro de este espacio.
                </p>
              </div>
              {canEdit && (
                <form
                  className={`${styles.inlineForm} ${styles.folderCreateForm}`}
                  data-testid="workspace-folder-create-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void addFolder();
                  }}
                >
                  {newFolderError && (
                    <p id="new-folder-error" role="alert" className={styles.inlineError}>
                      {newFolderError}
                    </p>
                  )}
                  <label>
                    Nueva carpeta
                    <input
                      aria-label="Nombre de carpeta"
                      aria-invalid={newFolderError ? true : undefined}
                      aria-describedby={newFolderError ? "new-folder-error" : undefined}
                      value={newFolder}
                      onChange={(event) => {
                        setNewFolder(event.target.value);
                        setNewFolderError("");
                      }}
                      placeholder={
                        currentFolder
                          ? "Nombre de subcarpeta"
                          : "Nombre de carpeta"
                      }
                    />
                  </label>
                  <label>
                    Quién puede verla
                    <select
                      aria-label="Quién puede ver la carpeta nueva"
                      value={effectiveNewFolderScope}
                      onChange={(event) => setNewFolderScope(event.target.value as "INHERIT" | "DEPENDENCY_SHARED" | "RESTRICTED")}
                    >
                      {currentFolder?.effectiveVisibilityScope === "RESTRICTED" ? <option value="INHERIT">Mismo acceso que la carpeta superior</option> : null}
                      {currentFolder?.effectiveVisibilityScope !== "RESTRICTED" ? <option value="DEPENDENCY_SHARED">Compartida con {selectedWorkspace?.name ?? "la dependencia"}</option> : null}
                      <option value="RESTRICTED">Sólo personas elegidas</option>
                    </select>
                  </label>
                  {currentFolder?.effectiveVisibilityScope === "RESTRICTED" ? <p className={styles.muted}>Para ampliar el acceso, cambiá primero el acceso de la carpeta superior.</p> : null}
                  {newFolderScope === "RESTRICTED" ? (
                    <div className={styles.memberForm}>
                      <label htmlFor="restricted-folder-search">Buscar personas de esta dependencia</label>
                      <div className={styles.inlineForm}>
                        <input
                          id="restricted-folder-search"
                          value={restrictedMemberQuery}
                          onChange={(event) => { setRestrictedMemberQuery(event.target.value); setRestrictedSearchAttempted(false); setRestrictedCandidates([]); }}
                          placeholder="Nombre o correo"
                        />
                        <button type="button" disabled={busy || restrictedMemberQuery.trim().length < 3} onClick={() => void findRestrictedCandidates()}>
                          Buscar personas
                        </button>
                      </div>
                      {restrictedCandidates.length ? (
                        <div role="group" aria-label="Personas autorizadas">
                          {restrictedCandidates.map((candidate) => (
                            <label key={candidate.id} className={styles.candidate}>
                              <input
                                type="checkbox"
                                checked={selectedRestrictedUsers.includes(candidate.id)}
                                onChange={() => toggleRestrictedUser(candidate.id, selectedRestrictedUsers, setSelectedRestrictedUsers)}
                              />
                              <span>{candidate.nombre} {candidate.apellido ?? ""}</span>
                            </label>
                          ))}
                        </div>
                      ) : (
                        <p className={styles.muted}>
                          {restrictedSearchAttempted
                            ? "No encontramos integrantes activos que coincidan con esa búsqueda."
                            : "Ingresá un nombre o correo de al menos 3 caracteres para buscar integrantes activos de esta dependencia."}
                        </p>
                      )}
                      <p className={styles.muted}>Personas seleccionadas: {selectedRestrictedUsers.length}. Quien crea la carpeta y quienes administran la dependencia conservan acceso.</p>
                    </div>
                  ) : null}
                  <button disabled={busy || !newFolder.trim()}>
                    {currentFolder ? "Crear subcarpeta" : "Crear carpeta"}
                  </button>
                </form>
              )}
            </div>
            {childFolders.length > 0 ? (
              <div className={styles.folderGrid} data-testid="workspace-folder-grid">
                {childFolders.map((folder) => (
                  <div
                    className={styles.folderRow}
                    data-testid="workspace-folder-card"
                    key={folder.id}
                  >
                    {renamingFolderId === folder.id ? (
                      <form
                        className={styles.folderRename}
                        onSubmit={(event) => {
                          event.preventDefault();
                          void renameFolder();
                        }}
                      >
                        <input
                          aria-label="Nuevo nombre de carpeta"
                          value={renamedFolder}
                          onChange={(event) =>
                            setRenamedFolder(event.target.value)
                          }
                        />
                        <button disabled={busy || !renamedFolder.trim()}>
                          Guardar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingFolderId("");
                            setRenamedFolder("");
                          }}
                        >
                          Cancelar
                        </button>
                      </form>
                    ) : (
                      <>
                        <button
                          className={styles.folderOpen}
                          data-testid="workspace-folder-open"
                          disabled={locationLocked}
                          onClick={() => openLocation(workspaceId, folder.id)}
                        >
                          <strong><LineIcon name="folder" className={styles.folderIcon} /><span>{folder.name}</span></strong>
                          <small>
                            {folder.visibilityLabel}
                            {folder.effectiveVisibilityScope === "RESTRICTED" && folder.authorizedCount !== undefined
                              ? ` · ${countLabel(folder.authorizedCount, "persona elegida", "personas elegidas")} · creador y administradores también acceden`
                              : ""} · {countLabel(folder._count.documents, "documento")} · {countLabel(folder._count.children, "subcarpeta")}
                          </small>
                        </button>
                        <div
                          className={styles.folderActions}
                          data-testid="workspace-folder-actions"
                        >
                          {folder.effectiveVisibilityScope === "RESTRICTED" && folder.canManageAccess ? (
                            <button aria-label={`Administrar quién puede ver ${folder.name}`} onClick={(event) => void openFolderAccess(folder, event.currentTarget)}>
                              Personas autorizadas
                            </button>
                          ) : null}
                          {canEdit && (
                            <button
                              aria-label={`Renombrar ${folder.name}`}
                              onClick={() => {
                                setRenamingFolderId(folder.id);
                                setRenamedFolder(folder.name);
                              }}
                            >
                              Renombrar
                            </button>
                          )}
                          {canEdit && (
                            <details className={styles.folderDelete}>
                              <summary>Eliminar carpeta</summary>
                              <form
                                onSubmit={(event) => {
                                  event.preventDefault();
                                  void deleteFolder(folder);
                                }}
                              >
                                <label htmlFor={`folder-delete-reason-${folder.id}`}>
                                  Motivo de eliminación
                                </label>
                                <input
                                  id={`folder-delete-reason-${folder.id}`}
                                  value={deletingFolderId === folder.id ? folderDeleteReason : ""}
                                  onFocus={() => {
                                    if (deletingFolderId !== folder.id) {
                                      setDeletingFolderId(folder.id);
                                      setFolderDeleteReason("");
                                    }
                                  }}
                                  onChange={(event) => {
                                    setDeletingFolderId(folder.id);
                                    setFolderDeleteReason(event.target.value);
                                  }}
                                  maxLength={500}
                                  minLength={5}
                                  required
                                />
                                <button
                                  type="submit"
                                  disabled={
                                    busy ||
                                    deletingFolderId !== folder.id ||
                                    folderDeleteReason.trim().length < 5 ||
                                    folder._count.documents > 0 ||
                                    folder._count.children > 0
                                  }
                                >
                                  Eliminar carpeta vacía
                                </button>
                                {folder._count.documents > 0 || folder._count.children > 0 ? (
                                  <small>Primero mové los documentos y subcarpetas.</small>
                                ) : null}
                              </form>
                            </details>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className={styles.emptyState}>
                {folderId
                  ? "Esta carpeta todavía no tiene subcarpetas."
                  : "Todavía no hay carpetas. Podés subir documentos a la raíz o crear una carpeta."}
              </p>
            )}
          </Card>

          <Card>
            <div className={styles.workspaceHeader}>
              <div>
                <p className={styles.eyebrow}>
                  {folderId ? "Contenido de carpeta" : "Documentos en la raíz"}
                </p>
                <h2>
                  {folderId
                    ? folderPath(folderId, folders)
                    : "Documentos sin carpeta"}
                </h2>
              </div>
              <span className={styles.muted}>{folderId ? "Ordenados por fecha de carga" : "La vista de raíz no incluye documentos guardados en carpetas."}</span>
            </div>
            {documents.length ? (
              <div className={styles.documentList}>
                {documents.map((item) => (
                  <article
                    className={styles.documentCard}
                    key={item.documentId}
                  >
                    <div>
                      <h3>
                        <Link
                          href={`/spaces/${workspaceId}/documents/${item.documentId}?workspaceId=${encodeURIComponent(workspaceId)}&workspaceName=${encodeURIComponent(selectedWorkspace?.name ?? "")}&folderId=${encodeURIComponent(folderId)}&searchFolderMode=${searchFolderMode}&searchPage=${pageNumber}&q=${encodeURIComponent(query)}`}
                        >
                          {item.document.file?.filename ?? item.document.title}
                        </Link>
                      </h3>
                      <div className={styles.resultMeta}>
                        <span>{statusLabel(item.document.status)}</span>
                        <span>{item.visibilityLabel ?? item.folder?.visibilityLabel ?? "Compartido"}</span>
                        <span>
                          {countLabel(item.document.extraction?.pageCount ?? 0, "página")}
                        </span>
                        <span>
                          {formatBytes(item.document.file?.sizeBytes ?? 0)}
                        </span>
                        <span>
                          Subido {formatDate(item.createdAt)} por{" "}
                          {item.uploadedBy.nombre}{" "}
                          {item.uploadedBy.apellido ?? ""}
                        </span>
                        {item.folder && (
                          <span>
                            Carpeta: {folderPath(item.folder.id, folders)}
                          </span>
                        )}
                      </div>
                      {item.document.status === "OCR_PROCESSING" && (
                        <p className={styles.muted}>
                          Procesando documento… La búsqueda se habilitará cuando termine.
                        </p>
                      )}
                      {item.document.status === "OCR_REQUIRED" && (
                        <p className={styles.muted}>{OCR_GUIDANCE}</p>
                      )}
                      {item.document.status === "OCR_FAILED" && (
                        <p className={styles.muted}>
                          No pudimos extraer el texto de este archivo.
                        </p>
                      )}
                    </div>
                    {canEdit && (
                      <div className={styles.documentActions}>
                        <label>
                          Mover a
                          <select
                            aria-label={`Mover ${item.document.file?.filename ?? item.document.title} a carpeta`}
                            value={documentMoveTargets[item.documentId] ?? ""}
                            onChange={(event) =>
                              setDocumentMoveTargets((current) => ({
                                ...current,
                                [item.documentId]: event.target.value,
                              }))
                            }
                          >
                            <option value="">Raíz</option>
                            {orderedFolders.map((folder) => (
                              <option key={folder.id} value={folder.id}>
                                {folderPath(folder.id, folders)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button
                          disabled={
                            busy ||
                            (documentMoveTargets[item.documentId] ?? "") ===
                              (item.folder?.id ?? "")
                          }
                          onClick={(event) => void moveDocument(item.documentId, event.currentTarget)}
                        >
                          Mover
                        </button>
                        {item.canMakePersonal && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={(event) => makeDocumentPersonal(item.documentId, event.currentTarget)}
                          >
                            Hacer personal
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <p className={styles.emptyState}>
                {folderId
                  ? canEdit ? "Esta carpeta está vacía. Podés subir archivos o mover documentos acá." : "Esta carpeta está vacía."
                  : canEdit ? "No hay documentos sin carpeta. Revisá las carpetas de la dependencia o subí un archivo a la raíz." : "No hay documentos sin carpeta. Revisá las carpetas de la dependencia."}
              </p>
            )}
          </Card>

          {selectedWorkspace?.role === "ADMIN" && (
            <Card>
              <div>
                <p className={styles.eyebrow}>Origen de documentos</p>
                <h2>Fuentes documentales</h2>
                <p className={styles.muted}>
                  Galilei usa la identidad del backend para leer carpetas UNC.
                  No se guardan credenciales de red.
                </p>
              </div>
              <form className={`${styles.inlineForm} ${manageStyles.alignedForm}`} onSubmit={(event) => void createSource(event)}>
                <label>
                  Nombre
                  <input
                    value={sourceName}
                    onChange={(event) => setSourceName(event.target.value)}
                    maxLength={120}
                    placeholder="Sentencias 2026"
                  />
                </label>
                <label>
                  Ruta de red
                  <input
                    value={sourcePath}
                    onChange={(event) => {
                      setSourcePath(event.target.value);
                      setSourceTestStatus("");
                    }}
                    placeholder={String.raw`\\servidor\share\carpeta`}
                    spellCheck={false}
                    autoCapitalize="off"
                  />
                </label>
                <button type="button" disabled={sourceBusy || !sourcePath.trim()} onClick={() => void testSourceAccess()}>
                  Probar acceso
                </button>
                <button className={styles.primaryButton} disabled={sourceBusy || !sourceName.trim() || sourceTestStatus !== "CONNECTED"}>
                  Guardar fuente
                </button>
                {sourceTestStatus && (
                  <span role="status" className={sourceTestStatus === "CONNECTED" ? styles.sourceConnected : styles.sourceError}>
                    {sourceTestStatus === "CONNECTED" ? "Conectada" : `Acceso: ${sourceTestStatus.replaceAll("_", " ").toLowerCase()}`}
                  </span>
                )}
              </form>
              {sources.length ? (
                <div className={styles.sourceList}>
                  {sources.map((source) => {
                    const run = source.lastRun;
                    const active = run && ["QUEUED", "RUNNING"].includes(run.status);
                    return (
                      <article className={styles.sourceRow} key={source.id}>
                        <div className={styles.sourceDetails}>
                          <strong>{source.name}</strong>
                          <code>{source.path}</code>
                          <small>
                            Estado: {source.status.replaceAll("_", " ").toLowerCase()} · {source.enabled ? "Activa" : "Pausada"} · {countLabel(source.fileCount, "registro")}
                          </small>
                          {run && (
                            <small>
                              Última ejecución: {run.status.toLowerCase()} · {countLabel(run.filesSeen, "visto")} ·{" "}
                              {countLabel(run.indexedCount, "disponible")} · {countLabel(run.newCount, "nuevo")} ·{" "}
                              {countLabel(run.modifiedCount, "modificado")} · {run.unchangedCount} sin cambios ·{" "}
                              {countLabel(run.missingCount, "ausente")} · {countLabel(run.errorCount, "error", "errores")} ·{" "}
                              {countLabel(run.hashCount, "hash", "hashes")} · {run.totalDurationMs} ms
                            </small>
                          )}
                          {source.lastError && <small className={styles.sourceError}>{source.lastError}</small>}
                          {run?.errorMessage && <small className={styles.sourceError}>{run.errorMessage}</small>}
                        </div>
                        <div className={styles.sourceActions}>
                          <button disabled={sourceBusy || !source.enabled || Boolean(active)} onClick={() => void scanSource(source)}>
                            {active ? "Escaneando…" : "Escanear ahora"}
                          </button>
                          <button disabled={sourceBusy || Boolean(active)} onClick={() => void toggleSource(source)}>
                            {source.enabled ? "Pausar" : "Reanudar"}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <p className={styles.emptyState}>Todavía no hay fuentes en este espacio.</p>
              )}
            </Card>
          )}

          {selectedWorkspace?.role === "ADMIN" && (
            <Card>
              <div>
                <p className={styles.eyebrow}>Administración del espacio</p>
                <h2>Miembros y permisos</h2>
                <p className={styles.muted} id="member-query-hint">
                  Ingresá al menos 3 caracteres del nombre o correo de una persona activa.
                  Los cambios afectan únicamente este espacio.
                </p>
              </div>
              <form
                className={styles.memberSearch}
                onSubmit={(event) => void findMemberCandidates(event)}
              >
                <div className={`${styles.inlineForm} ${manageStyles.alignedForm}`}>
                  <label>
                    Buscar persona
                    <input
                      aria-label="Buscar persona por nombre o correo"
                      aria-describedby="member-query-hint"
                      value={memberQuery}
                      onChange={(event) => setMemberQuery(event.target.value)}
                      placeholder="Nombre o correo"
                    />
                  </label>
                  <label>
                    Rol inicial
                    <select
                      aria-label="Rol para la nueva membresía"
                      value={memberRole}
                      onChange={(event) =>
                        setMemberRole(event.target.value as WorkspaceRole)
                      }
                    >
                      <option value="ADMIN">Administrador del espacio</option>
                      <option value="EDITOR">Editor</option>
                      <option value="VIEWER">Consulta</option>
                    </select>
                  </label>
                  <button disabled={busy || memberQuery.trim().length < 3}>
                    Buscar
                  </button>
                </div>
              </form>
              {memberCandidates.length > 0 && (
                <div
                  className={styles.candidateList}
                  aria-label="Personas encontradas"
                >
                  {memberCandidates.map((candidate) => (
                    <div className={styles.candidate} key={candidate.id}>
                      <span>
                        {candidate.nombre} {candidate.apellido ?? ""} ·{" "}
                        {candidate.email}
                      </span>
                      <button
                        disabled={busy}
                        onClick={() =>
                          void saveMember(candidate.id, memberRole)
                        }
                      >
                        Agregar como {ROLE_LABEL[memberRole]}
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {memberQuery.length >= 3 && memberCandidates.length === 0 && (
                <p className={styles.muted}>
                  Sin resultados para esta búsqueda. Verificá el nombre o
                  correo.
                </p>
              )}
              <div>
                <h3>Personas asignadas</h3>
                {members.map((member) => (
                  <div className={styles.memberRow} key={member.userId}>
                    <div className={styles.memberIdentity}>
                      <strong>
                        {member.user.nombre} {member.user.apellido ?? ""}
                      </strong>
                      <small>
                        {member.user.email} ·{" "}
                        {member.active ? "Activo" : "Acceso desactivado"}
                      </small>
                    </div>
                    <div className={styles.memberActions}>
                      <label>
                        Permiso
                        <select
                          aria-label={`Permiso de ${member.user.email}`}
                          disabled={
                            !member.active || member.userId === user?.id
                          }
                          value={memberRoleDrafts[member.userId] ?? member.role}
                          onChange={(event) =>
                            setMemberRoleDrafts((current) => ({
                              ...current,
                              [member.userId]: event.target
                                .value as WorkspaceRole,
                            }))
                          }
                        >
                          <option value="ADMIN">
                            Administrador del espacio
                          </option>
                          <option value="EDITOR">Editor</option>
                          <option value="VIEWER">Consulta</option>
                        </select>
                      </label>
                      {(memberRoleDrafts[member.userId] ?? member.role) !==
                        member.role && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            void saveMember(
                              member.userId,
                              memberRoleDrafts[member.userId] ?? member.role,
                              member.active,
                            )
                          }
                        >
                          Guardar permiso
                        </button>
                      )}
                      {member.active ? (
                        <button
                          className={styles.dangerButton}
                          disabled={busy || member.userId === user?.id}
                          onClick={(event) => {
                            rememberTrigger(event.currentTarget);
                            setPendingConfirmation({
                              kind: "member",
                              id: String(member.userId),
                              label: `${member.user.nombre} ${member.user.apellido ?? ""}`,
                              active: false,
                            });
                          }}
                        >
                          Quitar de esta dependencia
                        </button>
                      ) : (
                        <button
                          disabled={busy}
                          onClick={() =>
                            void saveMember(member.userId, member.role, true)
                          }
                        >
                          Reactivar
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {selectedWorkspace?.role === "ADMIN" && (
            <Card>
              <div>
                <p className={styles.eyebrow}>Registro reciente</p>
                <h2>Actividad del espacio</h2>
                <p className={styles.muted}>
                  Este registro muestra cargas y cambios recientes. Los documentos heredados siguen disponibles en sus carpetas aunque no tengan una actividad registrada.
                </p>
              </div>
              {activity.length ? (
                <ul className={styles.activityList}>
                  {activity.map((item) => (
                    <li key={item.id}>
                      <strong>
                        {item.nombre} {item.apellido ?? ""}
                      </strong>{" "}
                      ·{" "}
                      {item.descripcion?.trim() || formatAuditAction(item.accion)}
                      <time dateTime={item.createdAt}>
                        {formatDate(item.createdAt)}
                      </time>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.muted} role="status">
                  Todavía no hay cargas o cambios recientes en este espacio. Consultá los documentos desde sus carpetas.
                </p>
              )}
            </Card>
          )}
          </>
          )}
        </>
      ) : (
        <Card>
          <div>
            <p className={styles.eyebrow}>Acceso a documentos</p>
            <h2>Todavía no tenés una dependencia asignada</h2>
            <p className={styles.muted}>
              Contactá al administrador de Galilei para que te incorpore a un
              Juzgado, Sala o dependencia.
            </p>
          </div>
          {globalAdmin && (
            <p className={styles.muted}>
              Como administrador global podés crear espacios y gestionar su
              estado. Eso no habilita el acceso automático a sus documentos.
            </p>
          )}
        </Card>
      )}

      {globalAdmin && (
        <Card>
          <div className={styles.workspaceHeader}>
            <div>
              <p className={styles.eyebrow}>Administración global</p>
              <h2>Dependencias</h2>
              <p className={styles.muted}>
                Acá se administran las dependencias; el acceso a documentos
                sigue dependiendo de la membresía de cada espacio.
              </p>
            </div>
            <Button
              className={styles.primaryButton}
              aria-expanded={showCreateWorkspace}
              onClick={() => setShowCreateWorkspace((value) => !value)}
            >
              {showCreateWorkspace
                ? "Cerrar formulario"
                : "Crear espacio documental"}
            </Button>
          </div>
          {showCreateWorkspace && (
            <form
              className={`${styles.inlineForm} ${manageStyles.alignedForm}`}
              onSubmit={(event) => {
                event.preventDefault();
                void createWorkspace();
              }}
            >
              <label>
                Código de dependencia
                <input
                  aria-label="Código de dependencia"
                  value={depCode}
                  onChange={(event) => setDepCode(event.target.value)}
                  placeholder="JUZGADO-CIVIL-64"
                  required
                />
              </label>
              <label>
                Nombre visible
                <input
                  aria-label="Nombre de dependencia"
                  value={depName}
                  onChange={(event) => setDepName(event.target.value)}
                  placeholder="Juzgado Civil 64"
                  required
                />
              </label>
              <label>
                Tipo
                <select
                  aria-label="Tipo de dependencia"
                  value={depType}
                  onChange={(event) => setDepType(event.target.value)}
                >
                  <option value="JUZGADO">Juzgado</option>
                  <option value="SALA">Sala</option>
                  <option value="SECRETARIA">Secretaría</option>
                  <option value="DEPENDENCIA">Dependencia</option>
                </select>
              </label>
              <button className={styles.primaryButton} disabled={busy}>
                Crear espacio
              </button>
            </form>
          )}
          {adminWorkspaces.length > 0 ? (
            <div className={styles.adminList}>
              {adminWorkspaces.map((workspace) => (
                <div className={styles.adminLine} key={workspace.id}>
                  <div className={styles.adminIdentity}>
                    <strong>
                      {workspace.name} · {typeLabel(workspace.type)}
                    </strong>
                    <small>
                      {workspace.code} ·{" "}
                      {workspace.active ? "Activo" : "Desactivado"}
                    </small>
                    <small>
                      Administran:{" "}
                      {workspace.administrators.length
                        ? workspace.administrators
                            .map(
                              (admin) =>
                                `${admin.nombre} ${admin.apellido ?? ""} (${admin.email})`,
                            )
                            .join(", ")
                        : "Sin administrador activo"}
                    </small>
                  </div>
                  <button
                    className={workspace.active ? styles.dangerButton : ""}
                    disabled={busy}
                    onClick={(event) => {
                      rememberTrigger(event.currentTarget);
                      setPendingConfirmation({
                        kind: "workspace",
                        id: workspace.id,
                        label: workspace.name,
                        active: !workspace.active,
                      });
                    }}
                  >
                    {workspace.active
                      ? "Desactivar espacio"
                      : "Reactivar espacio"}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className={styles.emptyState}>
              Todavía no hay dependencias registradas.
            </p>
          )}
        </Card>
      )}

      {manageAccessFolderId && folderForAccessModal ? (
          <div className={styles.modalBackdrop} role="presentation">
            <dialog
              open
              className={`${styles.modal} ${styles.accessModal}`}
              aria-modal="true"
              aria-labelledby="folder-access-title"
              aria-describedby="folder-access-description"
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  event.stopPropagation();
                  setManageAccessFolderId("");
                  setManagedAccessPeople([]);
                  return;
                }
                if (event.key !== "Tab") return;
                const focusable = Array.from(
                  event.currentTarget.querySelectorAll<HTMLElement>(
                    'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
                  ),
                );
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                  event.preventDefault();
                  last?.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                  event.preventDefault();
                  first?.focus();
                }
              }}
            >
              <h2 id="folder-access-title">Personas autorizadas</h2>
              <p id="folder-access-description">
                {folderForAccessModal.name}. Sólo integrantes activos de {selectedWorkspace?.name ?? "esta dependencia"} pueden recibir acceso. Quien creó la carpeta y quienes administran la dependencia conservan acceso.
              </p>
              <form className={styles.memberSearch} onSubmit={(event) => void findRestrictedCandidates(event)}>
                <label htmlFor="folder-access-search">Buscar integrantes</label>
                <div className={styles.inlineForm}>
                  <input
                    id="folder-access-search"
                    value={restrictedMemberQuery}
                    onChange={(event) => { setRestrictedMemberQuery(event.target.value); setAccessSearchAttempted(false); setRestrictedCandidates([]); }}
                    placeholder="Nombre o correo"
                    autoComplete="off"
                  />
                  <button type="submit" disabled={busy || restrictedMemberQuery.trim().length < 3}>Buscar</button>
                </div>
              </form>
              <fieldset className={styles.accessPeople}>
                <legend>Quién puede ver esta carpeta</legend>
                {accessCandidates.map((person) => (
                  <label key={person.id} className={styles.candidate}>
                    <input
                      type="checkbox"
                      checked={managedAccessUsers.includes(person.id)}
                      onChange={() => toggleRestrictedUser(person.id, managedAccessUsers, setManagedAccessUsers)}
                    />
                    <span>{person.nombre} {person.apellido ?? ""}{person.email ? <small>{person.email}</small> : null}</span>
                  </label>
                ))}
                {!accessCandidates.length && !accessSearchAttempted ? <p className={styles.muted}>Buscá integrantes activos por nombre o correo para agregarlos o quitarlos.</p> : null}
                {accessSearchAttempted && !restrictedCandidates.length ? <p className={styles.muted}>No encontramos otros integrantes activos con ese nombre o correo.</p> : null}
              </fieldset>
              <p className={styles.muted}>Personas seleccionadas: {managedAccessUsers.length}</p>
              <div className={`${styles.modalActions} ${styles.accessActions}`}>
                {selectedWorkspace?.role === "ADMIN" ? (
                  <button type="button" className={styles.dangerButton} disabled={busy} onClick={() => void shareFolderWithDependency(folderForAccessModal)}>
                    Compartir con toda la dependencia
                  </button>
                ) : null}
                <button disabled={busy} onClick={() => { setManageAccessFolderId(""); setManagedAccessPeople([]); }}>Cancelar</button>
                <button className={styles.primaryButton} disabled={busy} onClick={() => void saveFolderAccess()}>
                  Guardar acceso
                </button>
              </div>
            </dialog>
          </div>
      ) : null}

      {pendingConfirmation && (
        <div className={styles.modalBackdrop} role="presentation">
          <section
            ref={confirmationDialogRef}
            className={styles.modal}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            aria-describedby="confirm-description"
          >
            <h2 id="confirm-title">
              {pendingConfirmation.kind === "member"
                ? "Quitar de esta dependencia"
                : pendingConfirmation.active
                  ? "Reactivar espacio"
                  : "Desactivar espacio"}
            </h2>
            <p id="confirm-description">
              {pendingConfirmation.kind === "member"
                ? `${pendingConfirmation.label} perderá acceso a ${selectedWorkspace?.name ?? "esta dependencia"}. Su cuenta seguirá existiendo en Galilei y el acceso podrá reactivarse después.`
                : pendingConfirmation.active
                  ? `${pendingConfirmation.label} volverá a estar disponible para sus miembros activos.`
                  : `${pendingConfirmation.label} y sus documentos dejarán de estar disponibles para todos sus miembros.`}
            </p>
            <div className={styles.modalActions}>
              <button
                ref={confirmationCancelRef}
                disabled={busy}
                onClick={() => setPendingConfirmation(null)}
              >
                Cancelar
              </button>
              <button
                className={styles.dangerButton}
                disabled={busy}
                onClick={() => {
                  const confirmation = pendingConfirmation;
                  if (confirmation.kind === "member")
                    void saveMember(
                      Number(confirmation.id),
                      members.find(
                        (member) => member.userId === Number(confirmation.id),
                      )?.role ?? "VIEWER",
                      false,
                    );
                  else {
                    const target = adminWorkspaces.find(
                      (workspace) => workspace.id === confirmation.id,
                    );
                    if (target)
                      void setWorkspaceActive(target, confirmation.active);
                  }
                }}
              >
                {pendingConfirmation.kind === "member"
                  ? "Quitar de esta dependencia"
                  : pendingConfirmation.active
                    ? "Reactivar"
                    : "Desactivar"}
              </button>
            </div>
          </section>
        </div>
      )}
      {pendingMoveConfirmation && (
        <div className={styles.modalBackdrop} role="presentation">
          <section
            ref={confirmationDialogRef}
            className={styles.modal}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="move-access-title"
            aria-describedby="move-access-description"
          >
            <h2 id="move-access-title">Confirmar cambio de acceso</h2>
            <p id="move-access-description">{pendingMoveConfirmation.consequence}</p>
            <p>Este movimiento cambia quién puede encontrar, ver y descargar el documento.</p>
            <div className={styles.modalActions}>
              <button ref={confirmationCancelRef} type="button" disabled={busy} onClick={() => setPendingMoveConfirmation(null)}>
                Cancelar
              </button>
              <button type="button" className={styles.primaryButton} disabled={busy} onClick={() => void confirmDocumentMove()}>
                {pendingMoveConfirmation.kind === "MAKE_PERSONAL" ? "Mover a Mis documentos" : "Mover documento"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
