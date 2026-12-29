'use client';

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { ComponentProps } from 'react';
import { Button } from '@/components/ui/Button';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import styles from './documento.module.css';

const LocalReader = lazy(async () => {
  const { CorpusPdfViewer } = await import('@/app/(admin)/corpus/[id]/CorpusPdfViewer');
  return { default: CorpusPdfViewer };
});

export function usePdfReaderMode() {
  const nativeAvailable = typeof window !== 'undefined' && navigator.pdfViewerEnabled;
  // WebKit can advertise a native reader but download a blob instead of
  // embedding it. Keep native reading opt-in there, including on iOS.
  const [compatible, setCompatible] = useState(() => !nativeAvailable ||
    (navigator.userAgent.includes('AppleWebKit/') && !('chrome' in window)));
  const [zoom, setZoom] = useState('auto');
  const toggle = nativeAvailable ? () => setCompatible((active) => !active) : undefined;
  return { compatible, toggle, zoom, setZoom };
}

export function PdfReaderControls({
  reader, showZoom = true,
}: { reader: ReturnType<typeof usePdfReaderMode>; showZoom?: boolean }) {
  return (
    <>
      {showZoom ? (
        <label className={styles.compactControl}>
          Zoom
          <select value={reader.zoom} onChange={(event) => reader.setZoom(event.target.value)}>
            <option value="auto">Ajustar</option>
            <option value="100">100%</option>
            <option value="125">125%</option>
            <option value="150">150%</option>
          </select>
        </label>
      ) : null}
      {reader.toggle ? (
        <Button variant="secondary" onClick={reader.toggle}>
          {reader.compatible ? 'Usar visor del navegador' : 'Usar visor compatible'}
        </Button>
      ) : null}
    </>
  );
}

type Props = Omit<ComponentProps<typeof LocalReader>, 'zoom' | 'absoluteScale' | 'onRenderTextLayerSuccess'> & {
  title: string;
  zoom: string;
  className?: string;
};

export function CompatiblePdfViewer({ title, zoom, className = '', ...props }: Props) {
  const reader = useRef<HTMLDivElement>(null);

  useEffect(() => {
    reader.current?.scrollTo(0, 0);
  }, [props.file, props.page]);

  const revealMatch = useCallback(() => {
    const viewport = reader.current;
    const active = viewport?.querySelector('mark.bjc-pdf-match-current');
    if (!viewport || !active) return;

    // Scroll just the document, keeping the search and its focus in place.
    const bounds = viewport.getBoundingClientRect();
    const hit = active.getBoundingClientRect();
    const { clientWidth, clientHeight } = viewport;
    const x = hit.left - bounds.left;
    const y = hit.top - bounds.top;
    viewport.scrollBy({
      left: x < 0 || x + hit.width > clientWidth ? x - Math.max(0, (clientWidth - hit.width) / 2) : 0,
      top: y < 0 || y + hit.height > clientHeight ? y - Math.max(0, (clientHeight - hit.height) / 2) : 0,
    });
  }, []);

  // PDF points are 1/72 inch, CSS pixels 1/96 inch.
  const absoluteScale = zoom === 'auto' ? undefined : (Number(zoom) / 100) * (96 / 72);

  return (
    <div
      className={`${styles.viewerFrameWrap} ${styles.compatibleViewer} ${className}`}
      ref={reader}
      role="region"
      aria-label={`Visor compatible: ${title}`}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard users must reach this scrollable PDF region with Tab.
      tabIndex={0}
    >
      <Suspense fallback={<LoadingSpinner label="Cargando visor compatible…" />}>
        <LocalReader
          {...props}
          absoluteScale={absoluteScale}
          onRenderTextLayerSuccess={props.matches.length ? revealMatch : undefined}
        />
      </Suspense>
    </div>
  );
}
