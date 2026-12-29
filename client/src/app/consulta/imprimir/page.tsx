'use client';

import { useState } from 'react';
import { ConsultaPrintView } from '@/components/consulta/ConsultaPrintView';
import { ButtonLink } from '@/components/ui/ButtonLink';
import ui from '@/components/ui/ui.module.css';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import type { ConsultaPublicaResultado } from '@/types/busqueda';

const PRINT_STORAGE_KEY = 'consulta-print-payload';

export default function ConsultaImprimirPage() {
  const [items] = useState<ConsultaPublicaResultado[] | null>(() => {
    if (typeof window === 'undefined') {
      return null;
    }
    const raw = localStorage.getItem(PRINT_STORAGE_KEY);
    if (!raw) {
      return [];
    }

    try {
      const value: unknown = JSON.parse(raw);
      if (!Array.isArray(value)) return [];
      const fields = ['numeroSumario', 'tema', 'numeroSentencia', 'sala', 'fecha', 'magistrados', 'caratula', 'expediente'];
      const valid = value.every((item) =>
        item && typeof item === 'object' && Number.isFinite(item.id) &&
        fields.every((field) => item[field] == null || typeof item[field] === 'string') &&
        typeof item.textoSumario === 'string' && Array.isArray(item.highlights) &&
        (!item.highlights.length || typeof item.highlights[0]?.texto === 'string'),
      );
      return valid ? value : [];
    } catch {
      return [];
    }
  });

  if (items === null) {
    return <LoadingSpinner label="Preparando impresión…" />;
  }

  if (items.length === 0) {
    return (
      <main className={ui.printEmpty}>
        <h1>Sin resultados para imprimir</h1>
        <p>Volvé a la consulta pública para buscar fallos o seleccionar resultados.</p>
        <ButtonLink href="/consulta" variant="secondary">Volver a la consulta pública</ButtonLink>
      </main>
    );
  }

  return <ConsultaPrintView items={items} />;
}
