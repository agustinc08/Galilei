'use client';

import { Link, useParams, useSearchParams } from '@/lib/router-compat';
import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { useAuth } from '@/hooks/use-auth';
import { api } from '@/lib/api';
import { formatDateInput } from '@/lib/utils';
import styles from '../digesto.module.css';

type CollectionView = {
  id: string;
  name: string;
  description: string | null;
  total: number;
  page: number;
  pageSize: number;
  documents: Array<{
    id: string;
    title: string;
    court: string | null;
    chamber: string | null;
    caseNumber: string | null;
    decisionDate: string | null;
  }>;
};

export default function DigestoCollectionPage() {
  const { id } = useParams<{ id: string }>();
  const page = useSearchParams().get('page') ?? '1';
  return <CollectionDetail key={JSON.stringify([id, page])} id={id ?? ''} page={page} />;
}

function CollectionDetail({ id, page }: { id: string; page: string }) {
  const { user } = useAuth();
  const canOpenCorpus = ['ADMIN', 'OPERADOR', 'REVISOR', 'JURISPRUDENCIA'].includes(user?.rol.nombre ?? '');
  const [collection, setCollection] = useState<CollectionView | null>(null);
  const [error, setError] = useState('');
  const target = '/digesto/' + encodeURIComponent(id);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void api.get<CollectionView>('/corpus/curation/digesto/collections/' + encodeURIComponent(id),
      { query: { page }, signal })
      .then((result) => { if (!signal.aborted) setCollection(result); })
      .catch((cause: unknown) => {
        if (!signal.aborted) setError(cause instanceof Error ? cause.message : 'No se pudo abrir la colección.');
      });
    return () => controller.abort();
  }, [id, page]);
  const pages = collection ? Math.max(1, Math.ceil(collection.total / collection.pageSize)) : 1;
  return <div className={styles.page}>
    <Link href="/digesto" className={styles.back}>← Colecciones</Link>
    <PageHeader title={collection?.name ?? 'Colección'} description={collection?.description ?? undefined} />
    {error ? <p role="alert" className={styles.error}>{error}</p> : null}
    {!error && !collection ? <p role="status">Cargando documentos…</p> : null}
    {collection ? <Card>
      <h2>Documentos ({collection.total.toLocaleString('es-AR')})</h2>
      {collection.documents.length ? <ul className={styles.list}>{collection.documents.map((doc) => <li key={doc.id}>
        {canOpenCorpus
          ? <Link href={'/corpus/' + encodeURIComponent(doc.id)}>{doc.title}</Link>
          : <strong>{doc.title}</strong>}
        <span> {[doc.caseNumber, doc.court, doc.chamber, formatDateInput(doc.decisionDate)].filter(Boolean).join(' · ')}</span>
      </li>)}</ul> : collection.page > 1 ? (
        <p>Esta página ya no tiene documentos. <Link href={target}>Volver a la primera página</Link></p>
      ) : <p>Esta colección todavía no tiene documentos vinculados.</p>}
      {pages > 1 && collection.page <= pages ? <nav aria-label="Páginas de la colección" className={styles.pagination}>
        {collection.page > 1 ? <Link href={target + '?page=' + (collection.page - 1)}>Anterior</Link> : null}
        <span>Página {collection.page} de {pages}</span>
        {collection.page < pages ? <Link href={target + '?page=' + (collection.page + 1)}>Siguiente</Link> : null}
      </nav> : null}
    </Card> : null}
  </div>;
}
