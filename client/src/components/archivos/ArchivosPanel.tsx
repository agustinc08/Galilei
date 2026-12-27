'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import styles from '@/components/sentencias/sentencias.module.css';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { StatusMessage } from '@/components/ui/StatusMessage';
import { Table } from '@/components/ui/Table';
import { api } from '@/lib/api';
import { downloadBlob, formatBytes, formatDateTime } from '@/lib/utils';
import type { ArchivoPdf } from '@/types/archivo';

type Props = {
  sentenciaId: number;
  readOnlyFiles?: ArchivoPdf[];
};

export function ArchivosPanel({ sentenciaId, readOnlyFiles }: Props) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [loadedFiles, setFiles] = useState<ArchivoPdf[]>([]);
  const files = readOnlyFiles ?? loadedFiles;
  const [isLoading, setIsLoading] = useState(!readOnlyFiles);
  const [listFailed, setListFailed] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadFiles = useCallback((signal?: AbortSignal) =>
    api.get<{ data: ArchivoPdf[] }>(`/archivos/sentencia/${sentenciaId}`, { signal })
      .then((response) => {
        if (signal?.aborted) return;
        setListFailed(false);
        setFiles(response.data);
      })
      .catch((loadError: unknown) => {
        if (signal?.aborted) return;
        setFiles([]);
        setListFailed(true);
        setError(loadError instanceof Error ? loadError.message : 'No se pudieron cargar los archivos.');
      })
      .finally(() => {
        if (!signal?.aborted) setIsLoading(false);
      }), [sentenciaId]);

  useEffect(() => {
    if (readOnlyFiles) return;
    const controller = new AbortController();
    void loadFiles(controller.signal);
    return () => controller.abort();
  }, [loadFiles, readOnlyFiles]);

  const refreshFiles = () => {
    setIsLoading(true);
    setError(null);
    return loadFiles();
  };

  const uploadFile = async (file: File) => {
    if (file.type !== 'application/pdf') {
      setError('Solo se permiten archivos PDF.');
      return;
    }

    setError(null);
    setMessage(null);
    setIsUploading(true);

    try {
      const formData = new FormData();
      formData.append('file', file);
      await api.post(`/archivos/upload/sentencia/${sentenciaId}`, formData);
      setMessage('PDF cargado correctamente.');
      await refreshFiles();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'No se pudo subir el PDF.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDownload = async (archivo: ArchivoPdf) => {
    try {
      const blob = await api.download(`/archivos/${archivo.id}/download`);
      downloadBlob(blob, archivo.nombreOriginal ?? archivo.nombreArchivo);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : 'No se pudo descargar el PDF.');
    }
  };

  return (
    <div className={styles.section}>
      {!readOnlyFiles ? <div className={styles.inlineActions}>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) {
              void uploadFile(file);
            }
            event.target.value = '';
          }}
        />
        <Button onClick={() => fileInputRef.current?.click()} disabled={isUploading || isLoading || listFailed}>
          {isUploading ? 'Subiendo PDF...' : 'Subir PDF'}
        </Button>
        <Button variant="secondary" disabled={isLoading || isUploading} onClick={() => void refreshFiles()}>
          Recargar
        </Button>
      </div> : null}

      {message ? <StatusMessage variant="success" title="Operación exitosa" message={message} /> : null}
      {error ? <StatusMessage variant="error" title="Error" message={error} /> : null}

      {isLoading ? (
        <LoadingSpinner label="Cargando archivos..." />
      ) : listFailed ? null : files.length === 0 ? (
        <EmptyState title="No hay PDFs asociados" description={readOnlyFiles ? 'Esta sentencia aún no tiene archivos disponibles.' : 'Subí un archivo PDF para esta sentencia.'} />
      ) : (
        <>
        <details>
          <summary>¿Por qué se conserva el PDF?</summary>
          <p>El original se conserva para acreditar su procedencia. Para retirarlo de la consulta pública, archivá el fallo desde su ficha.</p>
        </details>
        <Table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Archivo</th>
              <th>Tamaño</th>
              <th>Fecha</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {files.map((archivo) => (
              <tr key={archivo.id}>
                <td>{archivo.id}</td>
                <td>{archivo.nombreOriginal ?? archivo.nombreArchivo}</td>
                <td>{formatBytes(archivo.tamanioBytes)}</td>
                <td>{formatDateTime(archivo.createdAt)}</td>
                <td>
                  <div className={styles.inlineActions}>
                    <Button variant="secondary" onClick={() => void handleDownload(archivo)}>
                      Descargar
                    </Button>

                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
        </>
      )}
    </div>
  );
}
