'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from '@/lib/router-compat';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusMessage } from '@/components/ui/StatusMessage';
import type { ApiResponse } from '@/types/common';
import styles from '@/components/research/research-collections.module.css';
import { useComparisonSelection } from '@/components/comparison/ComparisonSelection';
import { EvolutionAddButton } from '@/components/evolution/EvolutionAddButton';

type CollectionItem = {
  id: number;
  nota: string | null;
  sentencia: {
    id: number;
    slugPublico: string | null;
    caratula: string | null;
    numeroSentencia: string | null;
    expediente: string | null;
    sala: string | null;
    fecha: string | null;
    tipoFallo: string | null;
  };
};

type CollectionDetail = {
  id: number;
  nombre: string;
  items: CollectionItem[];
};

type PageMeta = { total: number; page: number; pageSize: number; pageCount: number };

function collectionDownloadName(name: string, collectionId: number) {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/gu, '')
    .toLocaleLowerCase('en-US')
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/^-+|-+$/gu, '')
    .slice(0, 72)
    .replace(/-+$/gu, '');
  const safeSlug = slug || `coleccion-${collectionId}`;
  return `galilei-${safeSlug}-${new Date().toISOString().slice(0, 10)}.zip`;
}

export default function ResearchCollectionDetailPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const validId = Number.isSafeInteger(id) && id > 0;
  const [collection, setCollection] = useState<CollectionDetail | null>(null);
  const [meta, setMeta] = useState<PageMeta>({ total: 0, page: 1, pageSize: 25, pageCount: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [searchDraft, setSearchDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [draftNotes, setDraftNotes] = useState<Record<number, string>>({});
  const [savingNoteIds, setSavingNoteIds] = useState<Set<number>>(() => new Set());
  const [message, setMessage] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingCollection, setDeletingCollection] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deleteTriggerRef = useRef<HTMLButtonElement>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const deleteInFlightRef = useRef(false);
  const comparison = useComparisonSelection();

  useEffect(() => {
    if (!validId) return;
    let active = true;
    void api.get<ApiResponse<CollectionDetail> & { meta: PageMeta }>(
      `/research/collections/${id}`,
      { query: { q: searchQuery || undefined, page, pageSize: 25 } },
    ).then((response) => {
      if (!active) return;
      setError(null);
      setCollection(response.data);
      setMeta(response.meta);
      setNameDraft(response.data.nombre);
      setDraftNotes(Object.fromEntries(response.data.items.map((item) => [item.id, item.nota ?? ''])));
    }).catch(() => {
      if (active) setError('No se pudo abrir esta colección. Puede que no exista o no pertenezca a tu cuenta.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [id, page, reloadKey, searchQuery, validId]);

  const returnTo = useMemo(() => `/colecciones/${id}`, [id]);

  useEffect(() => {
    if (!confirmDeleteOpen) return;
    const returnFocus = deleteTriggerRef.current;
    const dialog = deleteDialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLButtonElement>('[data-safe-cancel]')?.focus();
    return () => {
      if (dialog.open) dialog.close();
      returnFocus?.focus();
    };
  }, [confirmDeleteOpen]);

  const rename = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nombre = nameDraft.trim();
    if (!nombre) return;
    setError(null);
    setMessage(null);
    try {
      const response = await api.patch<ApiResponse<CollectionDetail>>(`/research/collections/${id}`, { nombre });
      setCollection((current) => current ? { ...current, nombre: response.data.nombre } : current);
      setNameDraft(response.data.nombre);
      setMessage('Nombre de la colección actualizado.');
    } catch {
      setError('No se pudo renombrar la colección. Revisá si ya existe otra con ese nombre.');
    }
  };

  const saveNote = async (itemId: number) => {
    setSavingNoteIds((current) => new Set(current).add(itemId));
    setError(null);
    setMessage(null);
    try {
      await api.patch(`/research/collections/${id}/items/${itemId}/note`, { nota: draftNotes[itemId] ?? '' });
      setMessage('Nota privada guardada.');
      setReloadKey((current) => current + 1);
    } catch {
      setError('No se pudo guardar la nota.');
    } finally {
      setSavingNoteIds((current) => {
        const next = new Set(current);
        next.delete(itemId);
        return next;
      });
    }
  };

  const removeItem = async (itemId: number) => {
    setError(null);
    setMessage(null);
    try {
      await api.delete(`/research/collections/${id}/items/${itemId}`);
      setMessage('Fallo quitado de la colección. El documento original sigue disponible.');
      setReloadKey((current) => current + 1);
    } catch {
      setError('No se pudo quitar el fallo de la colección.');
    }
  };

  const removeCollection = async () => {
    if (deleteInFlightRef.current) return;
    deleteInFlightRef.current = true;
    setError(null);
    setDeleteError(null);
    setDeletingCollection(true);
    try {
      await api.delete(`/research/collections/${id}`);
      window.location.assign('/colecciones');
    } catch {
      setDeleteError('No se pudo eliminar la colección. Sigue disponible; intentá nuevamente.');
    } finally {
      deleteInFlightRef.current = false;
      setDeletingCollection(false);
    }
  };

  const exportCollection = async (currentCollection: CollectionDetail) => {
    setExporting(true);
    setError(null);
    setMessage(null);
    try {
      const blob = await api.download(`/research/collections/${id}/export`, {
        method: 'POST',
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = collectionDownloadName(
        currentCollection.nombre,
        currentCollection.id,
      );
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setMessage('La colección se exportó correctamente.');
    } catch {
      setError('No se pudo exportar la colección. Revisá el acceso e intentá nuevamente.');
    } finally {
      setExporting(false);
    }
  };

  const applySearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    setSearchQuery(searchDraft.trim());
  };

  if (!validId) {
    return <StatusMessage variant="error" title="Colección no disponible" message="La dirección de la colección no es válida." />;
  }
  if (loading && !collection) return <LoadingSpinner label="Cargando colección…" />;
  if (error && !collection) return <StatusMessage variant="error" title="Colección no disponible" message={error} />;
  if (!collection) return <EmptyState title="Colección no disponible" description="No encontramos una colección propia con esa dirección." />;

  return (
    <section className={styles.collectionPage}>
      <Link className={styles.collectionBackLink} href="/colecciones">← Mis colecciones</Link>
      <PageHeader title={collection.nombre} description="Colección privada. Los fallos se guardan como referencias; sus PDFs no se duplican." />
      {error ? <StatusMessage variant="error" title="No se pudo completar" message={error} /> : null}
      {message ? <StatusMessage variant="success" title="Listo" message={message} /> : null}

      <div className={styles.collectionToolbar}>
        <form className={styles.collectionForm} onSubmit={(event) => void rename(event)}>
          <label htmlFor="collection-name">Nombre de la colección</label>
          <input id="collection-name" value={nameDraft} maxLength={100} onChange={(event) => setNameDraft(event.target.value)} required />
          <Button type="submit" variant="secondary" disabled={!nameDraft.trim() || nameDraft.trim() === collection.nombre}>Renombrar</Button>
        </form>
        <Button variant="secondary" onClick={() => void exportCollection(collection)} disabled={exporting}>
          {exporting ? 'Preparando exportación…' : 'Exportar colección'}
        </Button>
        <Button variant="danger" onClick={(event) => { deleteTriggerRef.current = event.currentTarget; setDeleteError(null); setConfirmDeleteOpen(true); }}>Eliminar colección</Button>
      </div>

      {confirmDeleteOpen ? (
        <dialog
          ref={deleteDialogRef}
          className={styles.collectionDeleteDialog}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="collection-delete-title"
          aria-describedby="collection-delete-description"
          onCancel={(event) => {
            event.preventDefault();
            if (!deletingCollection) setConfirmDeleteOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !deletingCollection) {
              event.preventDefault();
              event.stopPropagation();
              setConfirmDeleteOpen(false);
              return;
            }
            if (event.key !== 'Tab') return;
            const focusable = Array.from(deleteDialogRef.current?.querySelectorAll<HTMLElement>(
              'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
            ) ?? []);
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
          <div className={styles.collectionDeleteContent}>
            <h2 id="collection-delete-title">Eliminar colección</h2>
            <p id="collection-delete-description">¿Eliminar la colección “{collection.nombre}”?</p>
            <p>Se quitarán de tu cuenta las referencias y notas privadas guardadas en esta colección. Los fallos originales y sus documentos no se eliminarán.</p>
            {deleteError ? <p className={styles.collectionDeleteError} role="alert">{deleteError}</p> : null}
            <div className={styles.collectionDeleteActions}>
              <Button data-safe-cancel type="button" variant="secondary" disabled={deletingCollection} onClick={() => setConfirmDeleteOpen(false)}>Cancelar</Button>
              <Button type="button" variant="danger" disabled={deletingCollection} onClick={() => void removeCollection()}>{deletingCollection ? 'Eliminando…' : 'Eliminar colección'}</Button>
            </div>
          </div>
        </dialog>
      ) : null}

      <form className={styles.collectionSearch} onSubmit={(event) => applySearch(event)}>
        <label htmlFor="collection-search">Filtrar por datos del fallo o por el texto de tus notas</label>
        <input id="collection-search" value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)} maxLength={100} placeholder="Carátula, expediente, Sala o nota" />
        <div className={styles.collectionActions}>
          <Button type="submit">Buscar en colección</Button>
          {searchQuery ? <Button type="button" variant="secondary" onClick={() => { setSearchDraft(''); setSearchQuery(''); setPage(1); }}>Limpiar filtro</Button> : null}
        </div>
      </form>

      {loading ? <LoadingSpinner label="Actualizando fallos…" /> : collection.items.length === 0 ? (
        <EmptyState title={searchQuery ? 'Sin coincidencias en esta colección' : 'La colección está vacía'} description={searchQuery ? 'Probá otro término o limpiá el filtro.' : 'Agregá fallos desde sus resultados o fichas públicas.'} />
      ) : (
        <div className={styles.collectionGrid}>
          {collection.items.map((item) => {
            const title = item.sentencia.caratula || item.sentencia.numeroSentencia || `Fallo ${item.sentencia.id}`;
            const sentenceHref = item.sentencia.slugPublico
              ? `/consulta/sentencia/${encodeURIComponent(item.sentencia.slugPublico)}?returnTo=${encodeURIComponent(returnTo)}`
              : `/consulta/sentencia/${item.sentencia.id}?returnTo=${encodeURIComponent(returnTo)}`;
            return (
              <article className={styles.collectionItem} key={item.id}>
                <div className={styles.collectionItemHeader}>
                  <h2><Link href={sentenceHref}>{title}</Link></h2>
                  <div className={styles.collectionActions}>
                    {item.sentencia.slugPublico ? (
                      <Button
                        variant={comparison.items.some((candidate) => candidate.slug === item.sentencia.slugPublico) ? 'secondary' : 'ghost'}
                        onClick={() => comparison.toggle({ slug: item.sentencia.slugPublico!, title })}
                      >
                        {comparison.items.some((candidate) => candidate.slug === item.sentencia.slugPublico) ? 'Quitar de comparación' : 'Agregar a comparación'}
                      </Button>
                    ) : null}
                    {item.sentencia.slugPublico ? <EvolutionAddButton slug={item.sentencia.slugPublico} title={title} /> : null}
                    <Button variant="ghost" onClick={() => void removeItem(item.id)}>Quitar de colección</Button>
                  </div>
                </div>
                <p className={styles.collectionItemMeta}>
                  {[item.sentencia.sala, item.sentencia.fecha ? new Date(item.sentencia.fecha).toLocaleDateString('es-AR', { timeZone: 'UTC' }) : null, item.sentencia.expediente ? `Expte. ${item.sentencia.expediente}` : null, item.sentencia.numeroSentencia ? `Sentencia ${item.sentencia.numeroSentencia}` : null].filter(Boolean).join(' · ') || 'Sin metadatos adicionales'}
                </p>
                <div className={styles.noteEditor}>
                  <label htmlFor={`note-${item.id}`}>Nota privada sobre este fallo</label>
                  <textarea
                    id={`note-${item.id}`}
                    value={draftNotes[item.id] ?? ''}
                    maxLength={5000}
                    onChange={(event) => setDraftNotes((current) => ({ ...current, [item.id]: event.target.value }))}
                    placeholder="Anotá por qué te sirve o qué considerando revisar…"
                  />
                  <Button variant="secondary" disabled={savingNoteIds.has(item.id)} onClick={() => void saveNote(item.id)}>
                    {savingNoteIds.has(item.id) ? 'Guardando…' : 'Guardar nota'}
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {meta.pageCount > 1 ? (
        <nav className={styles.pagination} aria-label="Páginas de la colección">
          <Button variant="secondary" disabled={meta.page <= 1} onClick={() => setPage((current) => current - 1)}>Anterior</Button>
          <span>Página {meta.page} de {meta.pageCount} · {meta.total} fallos</span>
          <Button variant="secondary" disabled={meta.page >= meta.pageCount} onClick={() => setPage((current) => current + 1)}>Siguiente</Button>
        </nav>
      ) : null}
    </section>
  );
}
