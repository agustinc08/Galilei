'use client';

import { ButtonLink } from '@/components/ui/ButtonLink';
import { useRef, useState } from 'react';
import { Link } from "@/lib/router-compat";
import { useRouter } from '@/lib/router-compat';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusMessage } from '@/components/ui/StatusMessage';
import styles from '@/components/sentencias/sentencias.module.css';
import { api, ApiError } from '@/lib/api';

type UploadResult = { data: { sentenciaId: number; status: string; pageCount: number | null; textAvailable: boolean } };

export default function NuevaSentenciaPage() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploaded, setUploaded] = useState<UploadResult['data'] | null>(null);
  const [existingSentenceId, setExistingSentenceId] = useState<string | number | null>(null);

  const chooseFile = (next: File | undefined) => {
    if (busy || !next) return;
    setFile(next);
    setUploaded(null);
    setError(null);
    setExistingSentenceId(null);
  };

  const submit = async () => {
    if (!file || busy || uploaded) return;
    setBusy(true);
    setError(null);
    setExistingSentenceId(null);
    try {
      const payload = new FormData();
      payload.append('file', file);
      const response = await api.post<UploadResult>('/archivos/upload/jurisprudencia', payload);
      setUploaded(response.data);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409 && cause.details && typeof cause.details === 'object' && 'existingSentenceId' in cause.details) {
        const candidate = cause.details.existingSentenceId;
        if (typeof candidate === 'string' || typeof candidate === 'number') setExistingSentenceId(candidate);
      }
      setError(cause instanceof ApiError && cause.status === 409
        ? 'Este archivo ya fue incorporado. Revisa el fallo existente antes de volver a cargarlo.'
        : 'No pudimos procesar este archivo. Comprueba que sea un PDF válido y vuelve a intentarlo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.draftPage}>
      <PageHeader
        title="Nuevo fallo"
        description="Primero incorporá el PDF. Después completá los datos y guardalo como borrador."
        actions={<ButtonLink href="/sentencias" variant="secondary">Volver a gestión</ButtonLink>}
      />
      <Card>
        <h2 style={{ marginTop: 0, color: '#173b5e', fontSize: 18 }}>Archivo del fallo</h2>
        <button
          type="button"
          className={styles.fileDrop}
          disabled={busy}
          onClick={() => input.current?.click()}
          onDragOver={(event) => { event.preventDefault(); if (!busy) setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => { event.preventDefault(); setDragging(false); chooseFile(event.dataTransfer.files[0]); }}
          style={{ borderColor: dragging ? '#4677c8' : undefined, background: dragging ? '#eef6ff' : undefined }}
        >
          <strong>{file ? file.name : 'Arrastrá el PDF acá o elegí un archivo'}</strong>
          <span>{file ? 'Elegí otro archivo para cambiar la selección.' : 'PDF de hasta 100 MB. El fallo quedará como borrador para completar y revisar antes de publicarlo.'}</span>
        </button>
        <input
          ref={input}
          type="file"
          accept="application/pdf,.pdf"
          hidden
          disabled={busy}
          onChange={(event) => {
            chooseFile(event.currentTarget.files?.[0]);
            event.currentTarget.value = '';
          }}
        />
        <div className={styles.draftActions}>
          {uploaded ? (
            <Button onClick={() => router.push(`/sentencias/${uploaded.sentenciaId}`)}>Completar datos del fallo</Button>
          ) : (
            <Button onClick={() => void submit()} disabled={!file || busy}>{busy ? 'Procesando documento…' : 'Subir PDF y continuar'}</Button>
          )}
          <Button variant="secondary" onClick={() => router.push('/consulta')}>Cancelar</Button>
        </div>
        {uploaded ? (
          <StatusMessage variant="success" title="PDF incorporado como borrador" message={uploaded.textAvailable ? `Documento válido${uploaded.pageCount ? ` de ${uploaded.pageCount} ${uploaded.pageCount === 1 ? 'página' : 'páginas'}` : ''}. Completá los datos y revisalo antes de publicar.` : 'El PDF es válido, pero todavía no tiene texto reconocible. Completá los datos y revisalo antes de publicar.'} />
        ) : null}
        {error ? <StatusMessage variant="error" title="No se pudo cargar el fallo" message={error} /> : null}
        {existingSentenceId ? <p><Link href={`/sentencias/${existingSentenceId}`}>Ver el fallo ya incorporado</Link></p> : null}
      </Card>
    </div>
  );
}
