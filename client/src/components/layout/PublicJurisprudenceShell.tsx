'use client';

import { Link, usePathname } from '@/lib/router-compat';
import { ComparisonTray } from "@/components/comparison/ComparisonSelection";
import { EvolutionTray } from "@/components/evolution/EvolutionSelection";
import styles from './public-jurisprudence.module.css';

function isImmersiveDocumentRoute(pathname: string) {
  return /^\/fallos\/[^/]+$/u.test(pathname) || /^\/consulta\/sentencia\/[^/]+\/documento$/u.test(pathname);
}

export function PublicJurisprudenceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (isImmersiveDocumentRoute(pathname) || pathname === '/consulta/imprimir') {
    return <>{children}</>;
  }

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Link className={styles.brand} href="/" title="Ir al inicio de la consulta pública">
          <strong>Jurisprudencia Civil</strong>
          <span>Cámara Nacional de Apelaciones en lo Civil</span>
        </Link>
        <Link className={styles.internalAccess} href="/login">Acceso interno</Link>
      </header>
      <ComparisonTray />
      <EvolutionTray />
      {children}
    </div>
  );
}
