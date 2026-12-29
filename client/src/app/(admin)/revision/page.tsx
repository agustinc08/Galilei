'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from '@/lib/router-compat';
import { Card } from '@/components/ui/Card';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { PageHeader } from '@/components/ui/PageHeader';
import { api } from '@/lib/api';
import { confidenceLabel, documentReviewStatusLabel, evidenceLabel, reviewStatusLabel } from '@/lib/review-presentation';
import styles from './revision.module.css';

type ReviewKind = 'classification' | 'candidate' | 'ocr' | 'sourceMissing' | 'failed' | 'metadata';
type Queue = { total: number; page: number; pageSize: number; results: Array<{ id: string; title: string; status: string; locations?: Array<{ id: string }>; caseNumber: string | null; associations: Array<{ id: string; targetId: string; confidence: string; reviewStatus: string; evidence: unknown }>; classifications: Array<{ id: string; category: string; value: string; origin: string; confidence: number | null; reviewStatus: string }> }> };

function sourceDocumentLabel(title: string): string {
  return !title.trim() || /^\d+$/u.test(title.trim()) ? 'Ver documento de origen' : title;
}

function SourceLink({ doc }: { doc: Queue['results'][number] }) {
  const title = sourceDocumentLabel(doc.title);
  const label = [title, doc.caseNumber].filter(Boolean).join(' · ');
  return <Link href={`/corpus/${encodeURIComponent(doc.id)}`} aria-label={`Abrir documento de origen · ${label}`}>{title}</Link>;
}

export default function RevisionPage() {
  const searchParams = useSearchParams();
  const [kind, setKind] = useState<ReviewKind>(() => {
    const filter = searchParams.get('filter') as ReviewKind | null;
    return filter && ['classification', 'candidate', 'ocr', 'sourceMissing', 'failed', 'metadata'].includes(filter) ? filter : 'candidate';
  });
  const [queue, setQueue] = useState<Queue | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const requestId = useRef(0);

  const clearQueue = useCallback(() => {
    requestId.current += 1;
    setQueue(null);
    setSelected([]);
    setError('');
  }, []);

  const changeQueue = (nextKind: ReviewKind, nextPage: number) => {
    if (busy || (kind === nextKind && page === nextPage)) return;
    // El filtro puede cambiar antes de que se ejecute el efecto de lectura.
    clearQueue();
    setKind(nextKind);
    setPage(nextPage);
  };

  const load = useCallback(async () => {
    clearQueue();
    const current = requestId.current;
    try {
      const result = await api.get<Queue>('/corpus/documents/admin/review', { query: { filter: kind, page, pageSize: 50 } });
      if (current !== requestId.current) return;
      // Una decisión puede quitar el último pendiente y hacer desaparecer esta página.
      const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize));
      if (!result.results.length && page > lastPage) {
        setPage(lastPage);
        return;
      }
      setQueue(result);
    } catch (cause) {
      if (current === requestId.current) setError(cause instanceof Error ? cause.message : 'No se pudo cargar la revisión.');
    }
  }, [clearQueue, kind, page]);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void load(), 0);
    return () => {
      window.clearTimeout(initialLoad);
      requestId.current += 1;
    };
  }, [load]);

  const saveDecision = async (save: () => Promise<unknown>, fallback: string) => {
    if (busy || !queue) return;
    setBusy(true);
    setError('');
    try {
      await save();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : fallback);
    } finally {
      setBusy(false);
    }
  };

  const reviewBatch = async (status: 'APPROVED' | 'REJECTED') => {
    if (busy || !queue || kind !== 'classification' || !selected.length) return;
    const action = status === 'APPROVED' ? 'aprobar' : 'rechazar';
    const preview = suggestions.filter((item) => selected.includes(item.id)).map((item) => `• ${sourceDocumentLabel(item.doc.title)}: ${item.value}`).join('\n');
    if (!window.confirm(`Vista previa: ${action} ${selected.length} clasificación(es).\n\n${preview}\n\nLa decisión quedará auditada. No existe deshacer automático.`)) return;
    await saveDecision(
      () => api.post('/corpus/curation/classifications/batch', { ids: selected, status }),
      'No se pudieron guardar las decisiones.',
    );
  };
  const reviewAssociation = async (id: string, status: 'APPROVED' | 'REJECTED') => {
    await saveDecision(
      () => api.patch(`/corpus/curation/associations/${id}`, { status }),
      'No se pudo revisar la asociación.',
    );
  };
  const editClassification = async (item: (Queue['results'][number]['classifications'][number]) & { doc: Queue['results'][number] }) => {
    const value = window.prompt('Editar tema sugerido antes de aprobarlo', item.value);
    if (value === null || !value.trim()) return;
    await saveDecision(
      () => api.patch(`/corpus/curation/classifications/${item.id}`, { status: 'APPROVED', category: item.category, value: value.trim() }),
      'No se pudo guardar el tema.',
    );
  };

  const suggestions = queue?.results.flatMap((doc) => doc.classifications.filter((item) => item.reviewStatus === 'SUGGESTED').map((item) => ({ ...item, doc }))) ?? [];
  const associations = queue?.results.flatMap((doc) => doc.associations.filter((item) => item.reviewStatus === 'REVIEW_PENDING').map((item) => ({ ...item, doc }))) ?? [];
  return <div className={styles.page}>
    <PageHeader title="Revisión" description="Decisiones humanas pendientes. Las sugerencias no se aprueban ni vinculan automáticamente." />
    <div className={styles.tabs} role="group" aria-label="Colas de revisión">
      {([['candidate', 'Asociaciones'], ['classification', 'Temas sugeridos'], ['ocr', 'OCR pendiente'], ['sourceMissing', 'Fuente faltante'], ['failed', 'Errores'], ['metadata', 'Metadatos']] as Array<[ReviewKind, string]>).map(([filter, label]) => (
        <button key={filter} type="button" disabled={busy} aria-pressed={kind === filter} onClick={() => changeQueue(filter, 1)}>
          {label}{kind === filter && queue ? ` · ${queue.total}` : ''}
        </button>
      ))}
    </div>
    {error ? <div className={styles.error}>
      <p role="alert">{error}</p>
      {!queue ? <button type="button" onClick={() => void load()}>Reintentar</button> : null}
    </div> : null}
    {busy && queue ? <p role="status">Guardando decisión…</p> : null}
    {!queue ? (error ? null : <LoadingSpinner label="Cargando la cola de revisión…" />) : kind === 'classification' ? <Card>
      <div className={styles.actions}><span>{selected.length} {selected.length === 1 ? 'seleccionada' : 'seleccionadas'} (máximo 20 por acción)</span><button disabled={!selected.length || busy} onClick={() => void reviewBatch('APPROVED')}>Aprobar seleccionadas</button><button disabled={!selected.length || busy} onClick={() => void reviewBatch('REJECTED')}>Rechazar seleccionadas</button></div>
      {suggestions.length ? <div className={styles.list}>{suggestions.map((item) => <div key={item.id} className={styles.row}>
        <input type="checkbox" aria-label={`Seleccionar sugerencia ${item.value}`} checked={selected.includes(item.id)} disabled={busy || (!selected.includes(item.id) && selected.length >= 20)} onChange={(event) => setSelected((ids) => event.target.checked ? [...ids, item.id] : ids.filter((id) => id !== item.id))} />
        <span><strong>{item.value}</strong><small>{item.category} · {item.origin} · confianza {item.confidence == null ? '—' : `${Math.round(item.confidence * 100)}%`}</small><SourceLink doc={item.doc} /><button type="button" disabled={busy} onClick={() => void editClassification(item)}>Editar y aprobar</button></span>
      </div>)}</div> : <p>No hay temas sugeridos pendientes en esta página.</p>}
    </Card> : kind === 'candidate' ? <Card>
      <p>{queue?.total.toLocaleString('es-AR') ?? '—'} {queue?.total === 1 ? 'documento' : 'documentos'} con sugerencias de asociación. Todas requieren revisión humana; la coincidencia automática no aprueba ni publica un vínculo.</p>
      {associations.length ? <div className={styles.list}>{associations.map((item) => {
        const validTarget = /^\d+$/.test(item.targetId);
        const reasonId = `association-reason-${encodeURIComponent(item.id)}`;
        return <article key={item.id} className={styles.row}>
          <span>
            <strong>{confidenceLabel(item.confidence)}</strong>
            <small>{reviewStatusLabel(item.reviewStatus)}</small>
            <small>Destino sugerido · referencia interna del fallo {validTarget ? `#${item.targetId}` : 'sin ID verificable'} · expediente {item.doc.caseNumber ?? 'no informado'}</small>
            <small className={styles.evidence}>Evidencia: {evidenceLabel(item.evidence)}</small>
            <SourceLink doc={item.doc} />
          </span>
          <div className={styles.decision}>
            {!validTarget ? <p id={reasonId} className={styles.note}>Para aprobar el vínculo se necesita un ID de sentencia verificable.</p> : null}
            <div className={styles.actions}>
              <button type="button" disabled={busy || !validTarget} aria-describedby={!validTarget ? reasonId : undefined} onClick={() => void reviewAssociation(item.id, 'APPROVED')}>Aprobar vínculo</button>
              <button type="button" disabled={busy} onClick={() => void reviewAssociation(item.id, 'REJECTED')}>Rechazar</button>
            </div>
          </div>
        </article>;
      })}</div> : <p>No hay asociaciones pendientes en esta página.</p>}
    </Card> : <Card>
      <p>{queue?.total.toLocaleString('es-AR') ?? '—'} {queue?.total === 1 ? 'documento' : 'documentos'} en esta cola.</p>
      {queue.results.length ? <div className={styles.list}>{queue.results.map((item) => <article key={item.id} className={styles.row}><span><strong>{item.title}</strong><small>Estado: {documentReviewStatusLabel(item.status)}{item.locations?.length ? ' · fuente faltante' : ''}</small><small>{item.caseNumber ?? 'Sin expediente'}</small><Link href={`/corpus/${encodeURIComponent(item.id)}`} aria-label={`Abrir documento · ${sourceDocumentLabel(item.title)}`}>Abrir documento</Link></span></article>)}</div> : <p>No hay documentos para revisar en esta página.</p>}
    </Card>}
    {queue && queue.total > queue.pageSize ? <div className={styles.pager}>
      <button type="button" disabled={busy || page <= 1} onClick={() => changeQueue(kind, page - 1)}>Anterior</button>
      <span>Página {queue.page} de {Math.ceil(queue.total / queue.pageSize)} · {queue.total.toLocaleString('es-AR')} documentos</span>
      <button type="button" disabled={busy || page * queue.pageSize >= queue.total} onClick={() => changeQueue(kind, page + 1)}>Siguiente</button>
    </div> : null}
  </div>;
}
