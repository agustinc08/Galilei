'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import styles from './consulta.module.css';

type Props = {
  open: boolean;
  saving: boolean;
  onClose: () => void;
  onSave: (name: string) => Promise<void>;
};

export function SavePublicSearchDialog({ open, saving, onClose, onSave }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState('');

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const trigger = document.activeElement;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLInputElement>('input')?.focus();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
      className={styles.modalOverlay}
      aria-modal="true"
      aria-labelledby="save-public-search-title"
      aria-describedby="save-public-search-description"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          if (!saving) onClose();
          return;
        }
        if (event.key !== 'Tab') return;
        const focusable = Array.from(
          dialogRef.current?.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
          ) ?? [],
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
      <form
        className={`${styles.modal} ${styles.saveSearchDialog}`}
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim() && !saving) void onSave(name.trim());
        }}
      >
        <strong id="save-public-search-title">Guardar búsqueda</strong>
        <p id="save-public-search-description">Se guardarán la consulta, los filtros y el orden actuales.</p>
        <Input
          label="Nombre"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={150}
          required
          autoComplete="off"
        />
        <div className={styles.saveSearchActions}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" disabled={saving || !name.trim()}>{saving ? 'Guardando…' : 'Guardar'}</Button>
        </div>
      </form>
    </dialog>
  );
}
