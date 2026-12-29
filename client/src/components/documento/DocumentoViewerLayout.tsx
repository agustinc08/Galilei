'use client';

import { useId, useState } from 'react';
import { Link } from "@/lib/router-compat";
import { Button } from '@/components/ui/Button';
import ui from '@/components/ui/ui.module.css';
import styles from './documento.module.css';

type Props = {
  as?: 'main' | 'div';
  title: string;
  subtitle?: string;
  backHref: string;
  backLabel?: string;
  viewportOffset?: number;
  productBrand?: string;
  sidePanel: React.ReactNode;
  viewer: React.ReactNode;
};

export function DocumentoViewerLayout({
  as: Shell = 'div',
  title,
  subtitle,
  backHref,
  backLabel = 'Volver',
  viewportOffset = 0,
  productBrand,
  sidePanel,
  viewer,
}: Props) {
  const panelId = useId();
  const [panelOpen, setPanelOpen] = useState(
    () => typeof window === 'undefined' || !window.matchMedia?.('(max-width: 640px)').matches,
  );

  return (
    <Shell
      className={styles.shell}
      style={{ '--document-viewer-offset': `${viewportOffset}px` } as React.CSSProperties}
    >
      <header className={styles.topbar}>
        <div className={styles.topbarTitle}>
          {productBrand ? <span className={styles.productBrand}>{productBrand}</span> : null}
          <h1>{title}</h1>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        <div className={styles.topbarActions}>
          <Link className={`${ui.button} ${ui.secondary}`} href={backHref}>
            {backLabel}
          </Link>
          <Button
            variant="secondary"
            aria-controls={panelId}
            aria-expanded={panelOpen}
            onClick={() => setPanelOpen((current) => !current)}
          >
            {panelOpen ? 'Ocultar panel' : 'Mostrar panel'}
          </Button>
        </div>
      </header>

      <div className={panelOpen ? styles.body : `${styles.body} ${styles.bodyPanelClosed}`}>
        <aside id={panelId} aria-label="Información del documento" className={panelOpen ? styles.sidePanel : styles.sidePanelHidden}>
          {sidePanel}
        </aside>
        <section className={styles.viewerArea} aria-label="Visor del documento">{viewer}</section>
      </div>
    </Shell>
  );
}
