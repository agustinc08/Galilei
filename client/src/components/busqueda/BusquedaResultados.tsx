'use client';

import { ButtonLink } from '@/components/ui/ButtonLink';
import styles from '@/components/sentencias/sentencias.module.css';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Table } from '@/components/ui/Table';
import { SafeSearchHighlight } from '@/components/consulta/SafeSearchHighlight';
import { CopySentenceCitationButton } from '@/components/sentencias/CopySentenceCitationButton';
import { trackEvento } from '@/lib/tracking';
import { formatDate } from '@/lib/utils';
import type { BusquedaResultado } from '@/types/busqueda';

type Props = {
  data: BusquedaResultado[];
  internal?: boolean;
  query?: string;
  returnTo?: string;
};

function internalResultHref(path: string, query?: string, returnTo?: string) {
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (returnTo) params.set('returnTo', returnTo);
  const search = params.toString();
  return `${path}${search ? `?${search}` : ''}`;
}

export function BusquedaResultados({ data, internal = false, query, returnTo }: Props) {
  if (data.length === 0) {
    return (
      <EmptyState
        title="Sin resultados"
        description="Probá cambiar el texto o quitar algunos filtros."
      />
    );
  }

  if (internal) {
    return (
      <Card>
        <Table>
          <thead>
            <tr>
              <th>Carátula</th>
              <th>Sala</th>
              <th>Fecha</th>
              <th>Resumen y coincidencias</th>
              <th>Relevancia</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {data.map((item) => (
              <tr key={item.sentencia.id}>
                <td>{item.sentencia.caratula ?? item.sentencia.numeroSentencia ?? `#${item.sentencia.id}`}</td>
                <td>{item.sentencia.sala ?? '-'}</td>
                <td>{formatDate(item.sentencia.fecha)}</td>
                <td>
                  <div className={styles.section}>
                    <span>{item.resumenBreve ?? '-'}</span>
                    {item.highlights.length > 0 ? (
                      <div className={styles.listGrid}>
                        {item.highlights.slice(0, 2).map((highlight) => (
                          <div
                            key={`${item.sentencia.id}-${highlight.campo}-${highlight.texto}`}
                            className={styles.listItem}
                          >
                            <strong>{highlight.campo}</strong>
                            <span className={styles.mutedText}>
                              <SafeSearchHighlight markup={highlight.texto} />
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </td>
                <td>
                  <div className={styles.section}>
                    <strong>{item.score}</strong>
                    <span className={styles.mutedText}>
                      {item.matchInfo.exactPhraseMatches} {item.matchInfo.exactPhraseMatches === 1 ? 'frase exacta' : 'frases exactas'}
                      {' · '}
                      {item.matchInfo.termMatches} {item.matchInfo.termMatches === 1 ? 'término' : 'términos'}
                    </span>
                    {item.criterioPrincipal ? (
                      <span className={styles.mutedText}>
                        Criterio principal: {item.criterioPrincipal}
                      </span>
                    ) : null}
                    {item.matchedFields.length ? (
                      <span className={styles.mutedText}>
                        Campos: {item.matchedFields.join(', ')}
                      </span>
                    ) : null}
                  </div>
                </td>
                <td>
                  <div className={styles.inlineActions}>
                    <ButtonLink href={internalResultHref(`/sentencias/${item.sentencia.id}`, undefined, returnTo)} variant="secondary">Abrir</ButtonLink>
                    <ButtonLink href={internalResultHref(`/sentencias/${item.sentencia.id}/documento`, query, returnTo)}
                      onClick={() =>
                        void trackEvento({
                          tipoEvento: 'view_documento',
                          sentenciaId: item.sentencia.id,
                          metadata: { origen: 'busqueda-avanzada' },
                        })
                      } variant="secondary">Ver documento</ButtonLink>
                    <CopySentenceCitationButton sentenciaId={item.sentencia.id} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    );
  }

  return (
    <div className={styles.listGrid}>
      {data.map((item) => (
        <article key={item.sentencia.id} className={styles.listItem}>
          <strong>{item.sentencia.caratula ?? item.sentencia.numeroSentencia ?? `Sentencia #${item.sentencia.id}`}</strong>
          <span className={styles.mutedText}>
            {item.sentencia.sala ?? 'Sin sala'} | {formatDate(item.sentencia.fecha)}
          </span>
          <div className={styles.badgeRow}>
            {item.sumariosRelevantes[0]?.tema ? <span className={styles.badge}>{item.sumariosRelevantes[0].tema}</span> : null}
            {item.sentencia.pdfDisponible || item.sentencia.archivoPdfId ? <span className={styles.badge}>PDF</span> : null}
            {item.sentencia.destacada ? <span className={styles.badge}>Destacada</span> : null}
            {item.sentencia.resumenPublicado ? <span className={styles.badge}>Resumen</span> : null}
          </div>
          <p>{item.resumenBreve ?? 'Sin resumen disponible.'}</p>
          {item.highlights.length > 0 ? (
            <div className={styles.section}>
              {item.highlights.slice(0, 2).map((highlight) => (
                <div
                  key={`${item.sentencia.id}-${highlight.campo}-${highlight.texto}`}
                  className={styles.mutedText}
                >
                  <SafeSearchHighlight markup={highlight.texto} />
                </div>
              ))}
            </div>
          ) : null}
          <div className={styles.inlineActions}>
            {item.sentencia.slugPublico ? (
              <ButtonLink href={`/consulta/sentencia/${item.sentencia.slugPublico}`} variant="secondary">Ver detalle</ButtonLink>
            ) : null}
            {item.sentencia.slugPublico ? (
              <ButtonLink href={`/consulta/sentencia/${item.sentencia.slugPublico}/documento${
                  query ? `?q=${encodeURIComponent(query)}` : ''
                }`} variant="secondary">Ver documento</ButtonLink>
            ) : null}
            <CopySentenceCitationButton sentenciaId={item.sentencia.id} />
          </div>
        </article>
      ))}
    </div>
  );
}
