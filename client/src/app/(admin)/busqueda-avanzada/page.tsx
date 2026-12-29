'use client';

import { ButtonLink } from '@/components/ui/ButtonLink';
import { useCallback, useEffect, useRef, useState } from 'react';
import styles from '@/components/sentencias/sentencias.module.css';
import { BusquedaJurisprudenciaForm } from '@/components/busqueda/BusquedaJurisprudenciaForm';
import { ResultadosJurisprudencia } from '@/components/busqueda/ResultadosJurisprudencia';
import { Card } from '@/components/ui/Card';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Select } from '@/components/ui/Select';
import { StatusMessage } from '@/components/ui/StatusMessage';
import { SuggestionTag } from '@/components/ui/SuggestionTag';
import { useCatalogos } from '@/hooks/use-catalogos';
import { api } from '@/lib/api';
import { limpiarFiltrosBusqueda } from '@/lib/busqueda';
import { trackEvento } from '@/lib/tracking';
import { downloadBlob } from '@/lib/utils';
import { highlightSearchSnippet } from '@/lib/search-snippet-highlight';
import { useAuth } from '@/hooks/use-auth';
import { canAccessAdvancedJurisprudenceSearch } from '@/lib/jurisprudence-search-access';
import { useSearchParams } from '@/lib/router-compat';
import { safeContextualReturnTarget } from '@/lib/contextual-navigation';
import type { PaginatedResponse } from '@/types/common';
import type { BusquedaAvanzadaFilters, BusquedaResultado, FederatedSearchPage } from '@/types/busqueda';
import advancedStyles from './busqueda-avanzada.module.css';

type AdvancedResponse = PaginatedResponse<BusquedaResultado> & {
  federated?: FederatedSearchPage;
};
type CollectionOption = { id: string; name: string; _count?: { memberships: number } };
type TaxonomyOption = { id: string; name: string };

const defaultFilters: BusquedaAvanzadaFilters = {
  q: '',
  digestoCollectionId: '',
  digestoTopicId: '',
  digestoTagId: '',
  fraseExacta: '',
  excluir: '',
  operador: 'AND',
  numeroSentencia: '',
  numeroSumario: '',
  expediente: '',
  caratula: '',
  actor: '',
  demandado: '',
  objeto: '',
  magistrados: '',
  sala: '',
  tipoFallo: '',
  tribunalOrigen: '',
  tema: '',
  fechaDesde: '',
  fechaHasta: '',
  anio: '',
  publicado: '',
  activo: '',
  soloConPdf: '',
  pdf: 'todos',
  soloConResumen: '',
  destacada: '',
  buscarEn: 'todo',
  sortBy: 'relevancia',
  sortOrder: 'desc',
  page: 1,
  pageSize: 10,
};

const SEARCH_HISTORY_STATE_KEY = '__bjcAdvancedSearchFilters';

function readSearchHistoryState(): BusquedaAvanzadaFilters | null {
  if (typeof window === 'undefined') return null;
  const state = window.history.state;
  if (!state || typeof state !== 'object') return null;
  const stored = (state as Record<string, unknown>)[SEARCH_HISTORY_STATE_KEY];
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return null;
  const value = stored as Partial<BusquedaAvanzadaFilters>;
  const page = Number(value.page);
  const pageSize = Number(value.pageSize);
  return {
    ...defaultFilters,
    ...value,
    page: Number.isSafeInteger(page) && page > 0 ? page : defaultFilters.page,
    pageSize: Number.isSafeInteger(pageSize) && pageSize > 0 ? pageSize : defaultFilters.pageSize,
  };
}

function saveSearchHistoryState(filters: BusquedaAvanzadaFilters) {
  const currentState = window.history.state;
  const state = currentState && typeof currentState === 'object'
    ? { ...currentState }
    : {};
  state[SEARCH_HISTORY_STATE_KEY] = filters;
  window.history.replaceState(state, '', window.location.href);
}

function clearSearchHistoryState() {
  const currentState = window.history.state;
  if (!currentState || typeof currentState !== 'object') return;
  const state = { ...currentState };
  delete state[SEARCH_HISTORY_STATE_KEY];
  window.history.replaceState(state, '', window.location.href);
}

export default function BusquedaAvanzadaPage() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const contextualReturn = safeContextualReturnTarget(searchParams.get('returnTo'));
  const advancedSearchReturnTo = `/busqueda-avanzada${searchParams.size ? `?${searchParams.toString()}` : ''}`;
  const [restoredFilters] = useState(() => readSearchHistoryState());
  const {
    salas: catalogoSalas,
    tiposFallo: catalogoTiposFallo,
    tribunalesOrigen: catalogoTribunalesOrigen,
  } = useCatalogos();
  const [filters, setFilters] = useState<BusquedaAvanzadaFilters>(restoredFilters ?? defaultFilters);
  const [result, setResult] = useState<AdvancedResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [collections, setCollections] = useState<CollectionOption[]>([]);
  const [topics, setTopics] = useState<TaxonomyOption[]>([]);
  const [tags, setTags] = useState<TaxonomyOption[]>([]);
  const restoreSearchOnMount = useRef(Boolean(restoredFilters?.q?.trim()));
  const canAdministerSearch = ['ADMIN', 'OPERADOR'].includes(user?.rol.nombre ?? '');
  const canExportAdvancedSearch = canAccessAdvancedJurisprudenceSearch(user?.rol.nombre);
  useEffect(() => {
    void api.get<CollectionOption[]>('/corpus/curation/digesto/collections').then(setCollections).catch(() => setCollections([]));
    void api.get<TaxonomyOption[]>('/corpus/curation/digesto/topics').then(setTopics).catch(() => setTopics([]));
    void api.get<TaxonomyOption[]>('/corpus/curation/digesto/tags').then(setTags).catch(() => setTags([]));
  }, []);
  const corpusResults = result?.federated?.results.filter((item) => item.sourceSystem === 'CORPUS') ?? [];
  const corpusOnlySearch = Boolean(filters.fuenteDocumental === 'CORPUS' || filters.digestoCollectionId || filters.digestoTopicId || filters.digestoTagId);
  const displayedTotal = corpusOnlySearch ? (result?.federated?.total ?? 0) : (result?.meta.total ?? 0);
  const displayedTotalExact = corpusOnlySearch ? (result?.federated?.totalExact ?? true) : (result?.meta.totalExact ?? true);
  const displayedHasMore = corpusOnlySearch ? (result?.federated?.hasMore ?? false) : (result?.meta.hasMore ?? false);
  const displayedPageSize = corpusOnlySearch ? (result?.federated?.pageSize ?? filters.pageSize ?? 10) : (result?.meta.pageSize ?? filters.pageSize ?? 10);
  const displayedPageCount = displayedTotalExact
    ? (corpusOnlySearch ? Math.max(1, Math.ceil(displayedTotal / displayedPageSize)) : (result?.meta.pageCount ?? 1))
    : (result?.meta.page ?? 1) + (displayedHasMore ? 1 : 0);

  const requestId = useRef(0);
  const [formRevision, setFormRevision] = useState(0);

  function clearResults() {
    requestId.current++;
    clearSearchHistoryState();
    setResult(null);
    setError(null);
    setFeedback(null);
    setIsLoading(false);
  }

  function selectTaxonomy(key: 'digestoCollectionId' | 'digestoTopicId' | 'digestoTagId', value: string) {
    clearResults();
    setFilters(current => ({ ...current, [key]: value, page: 1 }));
  }

  const load = useCallback(async (nextFilters = filters) => {
    const id = ++requestId.current;
    saveSearchHistoryState(nextFilters);
    setResult(null);
    setIsLoading(true);
    setError(null);
    try {
      const response = await api.get<AdvancedResponse>('/busqueda/avanzada', {
        query: limpiarFiltrosBusqueda(nextFilters),
      });
      if (requestId.current === id) setResult(response);
    } catch (loadError) {
      if (requestId.current !== id) return;
      setError(loadError instanceof Error ? loadError.message : 'No se pudo ejecutar la búsqueda.');
    } finally {
      if (requestId.current === id) setIsLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    if (!restoreSearchOnMount.current) return;
    restoreSearchOnMount.current = false;
    void load(filters);
  }, [filters, load]);

  const saveSearch = async () => {
    const nombre = window.prompt('Nombre para guardar esta búsqueda administrativa');
    if (!nombre) return;
    await api.post('/busquedas-guardadas', { nombre, queryJson: filters });
    setFeedback('Búsqueda administrativa guardada.');
  };

  const exportResults = async (format: string) => {
    const blob = await api.download('/busqueda/avanzada/exportar', {
      query: limpiarFiltrosBusqueda({ ...filters, formato: format }),
    });
    downloadBlob(blob, `busqueda-avanzada.${format}`);
    void trackEvento({
      tipoEvento: 'export_results',
      metadata: {
        origen: 'busqueda-avanzada',
        formato: format,
        query: filters.q ?? '',
      },
    });
  };

  return (
    <div className={`${styles.section} ${advancedStyles.advanced}`}>
      <PageHeader
        title="Búsqueda avanzada"
        description="Buscá sentencias o elegí Corpus para consultar documentos y transcripciones aprobadas."
        actions={contextualReturn ? (
          <ButtonLink href={contextualReturn.href} variant="ghost">← {contextualReturn.label}</ButtonLink>
        ) : null}
      />

      {feedback ? <StatusMessage variant="success" title="Operacion realizada" message={feedback} /> : null}
      {error ? <StatusMessage variant="error" title="Error" message={error} /> : null}

      <Card className={advancedStyles.source}>
        <Select
          id="search-source"
          label="Fuente documental"
          value={corpusOnlySearch ? 'CORPUS' : 'SENTENCIAS'}
          onChange={(event) => {
            const corpus = event.target.value === 'CORPUS';
            setFilters((current) => ({
              ...current,
              fuenteDocumental: corpus ? 'CORPUS' : undefined,
              page: 1,
              ...(!corpus ? { digestoCollectionId: '', digestoTopicId: '', digestoTagId: '' } : {}),
            }));
            clearResults();
          }}
          options={[
            { label: 'Sentencias', value: 'SENTENCIAS' },
            { label: 'Corpus general', value: 'CORPUS' },
          ]}
        />
      </Card>

      <BusquedaJurisprudenciaForm
        key={formRevision}
        modo="admin"
        valoresIniciales={filters}
        temas={[]}
        salas={catalogoSalas.map((item) => item.nombre)}
        tiposFallo={catalogoTiposFallo.map((item) => item.nombre)}
        tribunalesOrigen={catalogoTribunalesOrigen.map((item) => item.nombre)}
        onBuscar={(values) => {
          const next = { ...filters, ...values, fuenteDocumental: filters.fuenteDocumental, digestoCollectionId: filters.digestoCollectionId, digestoTopicId:filters.digestoTopicId, digestoTagId:filters.digestoTagId, page: 1 };
          setFilters(next);
          void load(next);
        }}
        onLimpiar={() => {
          clearResults();
          setFilters(defaultFilters);
          setFormRevision(value => value + 1);
        }}
        onGuardarBusqueda={canAdministerSearch ? () => void saveSearch() : undefined}
        onExportar={canExportAdvancedSearch ? exportResults : undefined}
        mostrarFiltrosInternos
        mostrarExportar={canExportAdvancedSearch}
        mostrarGuardarBusqueda={canAdministerSearch}
      />

      <Card className={advancedStyles.digesto}>
        <Select
          id="digestoCollectionId"
          label="Colección Digesto"
          value={filters.digestoCollectionId ?? ''}
          onChange={(event) => selectTaxonomy('digestoCollectionId', event.target.value)}
          options={[
            { label: 'Todas las colecciones', value: '' },
            ...collections.map((collection) => ({
              label: collection._count ? `${collection.name} (${collection._count.memberships})` : collection.name,
              value: collection.id,
            })),
          ]}
        />
        <Select
          id="digestoTopicId"
          label="Tema Digesto"
          value={filters.digestoTopicId ?? ''}
          onChange={(event) => selectTaxonomy('digestoTopicId', event.target.value)}
          options={[
            { label: 'Todos los temas', value: '' },
            ...topics.map((topic) => ({ label: topic.name, value: topic.id })),
          ]}
        />
        <Select
          id="digestoTagId"
          label="Etiqueta Digesto"
          value={filters.digestoTagId ?? ''}
          onChange={(event) => selectTaxonomy('digestoTagId', event.target.value)}
          options={[
            { label: 'Todas las etiquetas', value: '' },
            ...tags.map((tag) => ({ label: tag.name, value: tag.id })),
          ]}
        />
      </Card>

      {isLoading ? (
        <LoadingSpinner label="Buscando..." />
      ) : result ? (
        <>
          <Card>
            <div className={styles.summaryGrid}>
              <div className={styles.summaryItem}>
                <span>Resultados</span>
                <strong>{displayedTotalExact ? displayedTotal : `≥${displayedTotal}`}</strong>
              </div>
              <div className={styles.summaryItem}>
                <span>Orden aplicado</span>
                <strong>{result.meta.sortUsed ?? filters.sortBy}</strong>
              </div>
              <div className={styles.summaryItem}>
                <span>Página</span>
                <strong>{displayedTotalExact ? `${result.meta.page} / ${displayedPageCount}` : `${result.meta.page}${displayedHasMore ? '+' : ''}`}</strong>
              </div>
              {result.meta.expandedTerms?.length ? (
                <div className={styles.summaryItem}>
                  <span>Términos relacionados</span>
                  <strong style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {result.meta.expandedTerms.map((term) => (
                      <SuggestionTag key={term} label={term} />
                    ))}
                  </strong>
                </div>
              ) : null}
            </div>
          </Card>
          {result.federated?.partial ? (
            <StatusMessage
              variant="error"
              title="Resultados parciales"
              message="Una fuente de búsqueda no respondió. Los resultados visibles no incluyen necesariamente todos los documentos."
            />
          ) : null}
          {!corpusOnlySearch ? <ResultadosJurisprudencia modo="admin" data={result.data} query={filters.q} returnTo={advancedSearchReturnTo} /> : null}
          {corpusResults.length > 0 ? (
            <section className={`${styles.section} ${advancedStyles.corpus}`} aria-label="Documentos del Corpus">
              <PageHeader title="Corpus documental" description={`${corpusResults.length} ${corpusResults.length === 1 ? 'documento del corpus' : 'documentos del corpus'} en esta página de resultados federados.`} />
              {corpusResults.map((item) => (
                <Card key={item.id}>
                  <div className={styles.section}>
                    <div className={styles.inlineActions}>
                      <strong>{item.title ?? 'Documento institucional'}</strong>
                      <span className={styles.badge}>CORPUS · INTERNO</span>
                      {item.metadata.matchSource === 'OCR_APPROVED' ? <span className={styles.badge} aria-label="Texto proveniente de OCR revisado por una persona">OCR revisado</span> : null}
                      {item.metadata.matchSource === 'PDF_TEXT' ? <span className={styles.badge} aria-label="Texto extraído del PDF">Texto PDF</span> : null}
                      {typeof item.metadata.digestoCollections === 'string' && item.metadata.digestoCollections ? <span className={styles.badge}>DIGESTO · {item.metadata.digestoCollections}</span> : null}
                    </div>
                    <span>{[item.metadata.court, item.metadata.chamber, item.date ? new Date(item.date).toLocaleDateString('es-AR', { timeZone: 'UTC' }) : null].filter(Boolean).join(' · ') || 'Metadatos pendientes de revisión'}</span>
                    {typeof item.metadata.digestoTopics === 'string' && item.metadata.digestoTopics ? <span>Temas Digesto: {item.metadata.digestoTopics}</span> : null}
                    {typeof item.metadata.digestoTags === 'string' && item.metadata.digestoTags ? <span>Etiquetas: {item.metadata.digestoTags}</span> : null}
                    {item.snippet ? <p>{highlightSearchSnippet(item.snippet, { query: filters.q, exactPhrase: filters.fraseExacta, excluded: filters.excluir, className: styles.snippetMatch })}</p> : null}
                    {typeof item.metadata.pageNumber === 'number' && item.metadata.pageNumber > 0 ? <span>Página física {item.metadata.pageNumber}</span> : null}
                    <div className={styles.inlineActions}>
                      <ButtonLink
                        variant="secondary"
                        href={`/corpus/${encodeURIComponent(item.sourceId)}?q=${encodeURIComponent(filters.q ?? '')}${typeof item.metadata.pageNumber === 'number' && item.metadata.pageNumber > 0 ? `&page=${item.metadata.pageNumber}` : ''}`}
                      >
                        Abrir {item.title ?? 'documento'}
                        {typeof item.metadata.pageNumber === 'number' && item.metadata.pageNumber > 0
                          ? ` en página ${item.metadata.pageNumber}`
                          : ''}
                      </ButtonLink>
                    </div>
                  </div>
                </Card>
              ))}
            </section>
          ) : null}
          <Card>
            <Pagination
              page={result.meta.page}
              pageCount={displayedPageCount}
              total={displayedTotal}
              totalExact={displayedTotalExact}
              hasMore={displayedHasMore}
              pageSize={displayedPageSize}
              onPageChange={(page) => {
                const next = { ...filters, page };
                setFilters(next);
                void load(next);
              }}
              onPageSizeChange={(pageSize) => {
                const next = { ...filters, page: 1, pageSize };
                setFilters(next);
                void load(next);
              }}
            />
          </Card>
        </>
      ) : null}
    </div>
  );
}
