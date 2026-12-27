import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import styles from "./personal.module.css";

type Folder = { id: string; name: string; parentId: string | null };
type Item = { documentId: string; filename: string; version: string; folderId: string | null };
type Archive = { items: (Item & {archivedAt: string})[]; total: number };
export type Selection = { folder: Folder } | { item: Item } | { archives: true };
type Command = "RENAME" | "COPY" | "MOVE" | "ARCHIVE" | "RESTORE";
const labels = {RENAME:"Renombrar",COPY:"Copiar",MOVE:"Mover",ARCHIVE:"Archivar",RESTORE:"Restaurar"};
const success = {RENAME:"Nombre actualizado.",COPY:"Copia creada.",MOVE:"Documento movido.",ARCHIVE:"Documento archivado. Podés recuperarlo desde Archivados.",RESTORE:"Documento restaurado."};

function location(folder: Folder, folders: Map<string, Folder>) {
  const parts = [folder.name];
  let parent = folder.parentId;
  const visited = new Set([folder.id]);
  while (parent && !visited.has(parent)) {
    visited.add(parent);
    const ancestor = folders.get(parent);
    if (!ancestor) break;
    parts.unshift(ancestor.name);
    parent = ancestor.parentId;
  }
  return parts.join(" / ");
}

export function PersonalOrganizer({selection,folders,onClose,onSaved}:{
  selection: Selection; folders: Folder[]; onClose: () => void; onSaved:(notice:string)=>void;
}) {
  const ref=useRef<HTMLDialogElement>(null);
  const folder="folder" in selection ? selection.folder:null;
  const [item,setItem]=useState<Item|null>("item" in selection ? selection.item:null);
  const [command,setCommand]=useState<Command>("archives" in selection?"RESTORE":"RENAME");
  const [name,setName]=useState(item?.filename ?? folder?.name ?? "");
  const [destination,setDestination]=useState(item?.folderId ?? "");
  const [page,setPage]=useState(1);
  const [archives,setArchives]=useState<Archive|null>(null);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  const browsing=command==="RESTORE" && !item;
  const list = new Map(folders.map(f=>[f.id,f]));

  useEffect(()=>{
    const modal=ref.current!;
    modal.showModal();
    return ()=>modal.close();
  },[]);
  useEffect(()=>{
    if(!browsing) return;
    const controller=new AbortController();
    void api.get<Archive>("personal/archives",{query:{page},signal:controller.signal,cache:"no-store"})
      .then(data=>{if(!controller.signal.aborted)setArchives(data);})
      .catch(()=>{if(!controller.signal.aborted)setError("No pudimos cargar tus documentos archivados.");});
    return ()=>controller.abort();
  },[page,browsing]);

  const save=async(event:React.FormEvent)=>{
    event.preventDefault();
    if(pending)return;
    setPending(true);
    setError("");
    try {
      if(folder) {
        await api.patch("personal/folders/"+folder.id,{name,expectedName:folder.name});
      } else if(item) {
        await api.patch("personal/documents/"+item.documentId,{
          action:command, expectedVersion:item.version,
          ...(["RENAME","COPY","RESTORE"].includes(command)?{filename:name}:{}),
          ...(["MOVE","COPY","RESTORE"].includes(command)?{folderId:destination||null}:{}),
        });
      } else return;
      onSaved(success[command]);
    } catch(cause) {
      setError(cause instanceof ApiError ? cause.message : "Se perdió la conexión. Comprobá la carpeta antes de volver a intentar.");
    } finally { setPending(false); }
  };
  return (
    <dialog className={styles.organizer} ref={ref} aria-labelledby="organize-title"
      onCancel={event=>{event.preventDefault();if(!pending)onClose();}}>
      <form className={styles.modal} onSubmit={(event)=>void save(event)}>
        <h2 id="organize-title">{folder?"Renombrar carpeta":browsing?"Archivados":command==="RESTORE"?"Restaurar documento":"Organizar documento"}</h2>
        {browsing ? <>
          <p>Solo vos podés ver y restaurar estos documentos. No se eliminan automáticamente.</p>
          {!archives && !error && <p role="status">Cargando archivos…</p>}
          {archives?.total===0 && <p>Todavía no archivaste documentos.</p>}
          <ul className={styles.archiveList}>
            {archives?.items.map(entry=><li key={entry.documentId}>
              <div>{entry.filename}<small>Archivado el {new Date(entry.archivedAt).toLocaleDateString("es-AR")}</small></div>
              <button type="button" className={styles.secondary} aria-label={"Restaurar "+entry.filename} onClick={()=>{
                setItem(entry);setError("");setName(entry.filename);setDestination(entry.folderId && list.has(entry.folderId)?entry.folderId:"");
              }}>Restaurar</button>
            </li>)}
          </ul>
          {archives && archives.total>25 && <div className={styles.modalActions}>
            <button type="button" disabled={page===1} onClick={()=>{setArchives(null);setPage(page-1);}}>Anterior</button>
            <span>Página {page}</span>
            <button type="button" disabled={page*25>=archives.total} onClick={()=>{setArchives(null);setPage(page+1);}}>Siguiente</button>
          </div>}
        </> : <>
          {item && <p>{item.filename}</p>}
          {!folder && command!=="RESTORE" && <>
            <label htmlFor="document-action">Acción</label>
            <select id="document-action" disabled={pending} value={command} onChange={event=>{
              setCommand(event.target.value as Command);setError("");setName(item?.filename??"");setDestination(item?.folderId??"");
            }}>
              {(["RENAME","MOVE","COPY","ARCHIVE"] as const).map(action=><option key={action} value={action}>{labels[action]}</option>)}
            </select>
          </>}
          {command==="ARCHIVE" ? <p>El archivo saldrá de tus carpetas y de las búsquedas. Podés recuperarlo desde Archivados.</p>:<>
            {command!=="MOVE" && <>
              <label htmlFor="personal-new-name">{folder?"Nombre de la carpeta":"Nombre con extensión"}</label>
              <input id="personal-new-name" required disabled={pending} value={name} maxLength={folder?100:510} onChange={e=>setName(e.target.value)} />
            </>}
            {command!=="RENAME" && <>
              <label htmlFor="personal-target">Carpeta de destino</label>
              <select id="personal-target" disabled={pending} value={destination} onChange={e=>setDestination(e.target.value)}>
                <option value="">Mis documentos</option>
                {folders.map(f=><option value={f.id} key={f.id}>{location(f,list)}</option>)}
              </select>
            </>}
          </>}
        </>}
        {error && <p role="alert">{error}</p>}
        <div className={styles.modalActions}>
          <button className={styles.secondary} type="button" disabled={pending} onClick={onClose}>{browsing?"Cerrar":"Cancelar"}</button>
          {!browsing && <button className={styles.primary} type="submit" disabled={pending||!name.trim()||(command==="MOVE"&&destination===(item?.folderId||""))}>
            {pending?"Guardando…":labels[command]}
          </button>}
        </div>
      </form>
    </dialog>
  );
}
