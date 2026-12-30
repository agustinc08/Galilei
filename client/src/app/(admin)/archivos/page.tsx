'use client';

import { useEffect, useState } from 'react';
import { Link } from "@/lib/router-compat";
import { ArchivosPanel } from '@/components/archivos/ArchivosPanel';
import styles from '@/components/sentencias/sentencias.module.css';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusMessage } from '@/components/ui/StatusMessage';
import { Table } from '@/components/ui/Table';
import ui from '@/components/ui/ui.module.css';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import type { PaginatedResponse } from '@/types/common';
import type { Sentencia } from '@/types/sentencia';

export default function ArchivosPage() {
  const [selectedSentenciaId, setSelectedSentenciaId] = useState<number | null>(null);
  const [sentenciaId, setSentenciaId] = useState('');
  const [recent, setRecent] = useState<Sentencia[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadRecent = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const response = await api.get<PaginatedResponse<Sentencia>>('/sentencias', {
          query: { page: 1, pageSize: 10, activo: true },
        });
        setRecent(response.data);
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'No se pudieron cargar las sentencias recientes.',
        );
      } finally {
        setIsLoading(false);
      }
    };

    void loadRecent();
  }, []);

  const numericId = Number(sentenciaId);
  const validId = /^[1-9]\d*$/u.test(sentenciaId) && numericId <= 2147483647;

  return (
    <div className={styles.section}>
      <PageHeader
        title="Archivos PDF"
        description="Carga, descarga y administración de archivos asociados a sentencias."
      />

      {error ? <StatusMessage variant="error" title="Error" message={error} /> : null}

      <Card>
        <div className={styles.section}>
          <strong>Seleccionar sentencia</strong>
          <form className={styles.fileLookup} onSubmit={(event) => {
            event.preventDefault();
            if (validId) setSelectedSentenciaId(numericId);
          }}>
            <Input
              label="ID de sentencia"
              type="text"
              inputMode="numeric"
              aria-invalid={Boolean(sentenciaId) && !validId}
              aria-describedby="sentencia-id-hint"
              value={sentenciaId}
              onChange={(event) => {
                setSentenciaId(event.target.value.trim());
                setSelectedSentenciaId(null);
              }}
            />
            <Button type="submit" disabled={!validId}>Consultar archivos</Button>
          </form>
          <p id="sentencia-id-hint" role="status">
            {sentenciaId && !validId ? 'Ingresá un ID entero entre 1 y 2147483647.' : 'Ingresá el ID o elegí una sentencia reciente para administrar sus PDF.'}
          </p>
        </div>
      </Card>

      {isLoading ? (
        <LoadingSpinner label="Cargando sentencias recientes..." />
      ) : recent.length === 0 ? (
        <EmptyState
          title="No hay sentencias recientes"
          description="Cuando existan sentencias cargadas podrás administrar sus archivos desde aquí."
        />
      ) : (
        <Card>
          <div className={`${styles.section} ${styles.responsiveRecords}`}>
            <strong>Sentencias recientes</strong>
            <Table>
              <thead>
                <tr>
                  <th scope="col">ID</th>
                  <th scope="col">Número</th>
                  <th scope="col">Sala</th>
                  <th scope="col">Fecha</th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((sentencia) => (
                  <tr key={sentencia.id}>
                    <td><span className={styles.recordLabel} aria-hidden="true">ID</span>{sentencia.id}</td>
                    <td><span className={styles.recordLabel} aria-hidden="true">Número</span>{sentencia.numeroSentencia ?? '-'}</td>
                    <td><span className={styles.recordLabel} aria-hidden="true">Sala</span>{sentencia.sala ?? '-'}</td>
                    <td><span className={styles.recordLabel} aria-hidden="true">Fecha</span>{formatDate(sentencia.fecha)}</td>
                    <td>
                      <div className={styles.inlineActions}>
                        <Button variant="secondary" onClick={() => { setSentenciaId(String(sentencia.id)); setSelectedSentenciaId(sentencia.id); }}>
                          Administrar PDFs
                        </Button>
                        <Link href={`/sentencias/${sentencia.id}`} className={`${ui.button} ${ui.secondary}`}>
                          Ver sentencia
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        </Card>
      )}

      {selectedSentenciaId !== null ? (
        <Card>
          <div className={styles.section}>
            <strong>PDFs de la sentencia #{selectedSentenciaId}</strong>
            <ArchivosPanel key={selectedSentenciaId} sentenciaId={selectedSentenciaId} />
          </div>
        </Card>
      ) : null}
    </div>
  );
}
