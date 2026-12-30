"use client";

import { Link } from "@/lib/router-compat";
import { usePathname, useSearchParams } from "@/lib/router-compat";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import { Button } from "../ui/Button";
import { LineIcon } from "../ui/LineIcon";
import { ComparisonTray } from "@/components/comparison/ComparisonSelection";
import { EvolutionTray } from "@/components/evolution/EvolutionSelection";
import styles from "./layout.module.css";

const mainDestinations = [
  {
    href: "/busqueda",
    label: "Jurisprudencia",
    key: "jurisprudencia",
    icon: "research",
  },
  {
    href: "/spaces",
    label: "Mi Sala / Juzgado",
    key: "spaces",
    icon: "workspace",
  },
  {
    href: "/personal",
    label: "Mis documentos",
    key: "personal",
    icon: "personal",
  },
  {
    href: "/colecciones",
    label: "Mis colecciones",
    key: "collections",
    icon: "collections",
  },
] as const;

const sectionTitles: Record<string, string> = {
  "/admin/logs": "Registros",
  "/admin/usuarios": "Usuarios",
  "/admin/jurisprudencia/ocr": "Revisión de OCR",
  "/archivos": "Archivos PDF",
  "/citas-pendientes": "Revisión de citas",
  "/corpus": "Documentos del repositorio",
  "/dashboard": "Panel técnico",
  "/digesto": "Digesto",
  "/estadisticas": "Estadísticas",
  "/favoritos": "Favoritos",
  "/institutos-juridicos": "Catálogo de voces jurídicas",
  "/jurisprudencia/ingreso": "Ingreso de jurisprudencia",
  "/normas": "Normas y artículos",
  "/perfil": "Mi perfil",
  "/revision": "Revisar pendientes",
  "/sentencias": "Sentencias",
  "/sumarios": "Sumarios",
};

function activeDestination(pathname: string) {
  if (pathname.startsWith("/reportar-problema")) return "report-problem";
  if (pathname.startsWith("/admin/reportes-problemas"))
    return "admin-reportes-problemas";
  if (pathname.startsWith("/spaces")) return "spaces";
  if (pathname.startsWith("/personal")) return "personal";
  if (pathname.startsWith("/colecciones")) return "collections";
  if (pathname.startsWith("/busquedas-guardadas")) return "saved-searches";
  if (
    pathname === "/busqueda" ||
    pathname.startsWith("/busqueda/") ||
    pathname === "/busqueda-avanzada" ||
    pathname.startsWith("/consulta") ||
    pathname.startsWith("/fallos") ||
    pathname.startsWith("/jurisprudencia") ||
    pathname.startsWith("/sentencias") ||
    pathname.startsWith("/sumarios") ||
    pathname.startsWith("/revision") ||
    pathname.startsWith("/admin/jurisprudencia/ocr")
  ) {
    return "jurisprudencia";
  }
  return null;
}

function breadcrumbLabel(key: string | null) {
  if (key === "report-problem") return "Reportar un problema";
  if (key === "admin-reportes-problemas") return "Problemas reportados";
  if (key === "saved-searches") return "Búsquedas guardadas";
  return mainDestinations.find((item) => item.key === key)?.label ?? null;
}

function accountInitials(name: string, surname?: string | null) {
  const first = name.trim().split(/\s+/u).filter(Boolean)[0] ?? "";
  const last = surname?.trim().split(/\s+/u).filter(Boolean).at(-1) ?? "";
  const letters = last
    ? `${first[0] ?? ""}${last[0] ?? ""}`
    : Array.from(first).slice(0, 2).join("");
  return letters.toLocaleUpperCase("es-AR") || "U";
}

function NavigationIcon({
  name,
}: {
  name: (typeof mainDestinations)[number]["icon"];
}) {
  const paths = {
    research: (
      <>
        <path d="M7 3.75h7l4 4v12.5H7z" />
        <path d="M14 3.75v4h4M10 12h5M10 15.5h5" />
      </>
    ),
    workspace: (
      <>
        <path d="M3.75 20.25h16.5M5.5 20.25V6.5l6.5-3 6.5 3v13.75" />
        <path d="M9 8.5h.01M15 8.5h.01M9 12h.01M15 12h.01M10 20v-4h4v4" />
      </>
    ),
    personal: (
      <>
        <path d="M3.75 7.25h6l1.75 2h8.75v10.5H3.75z" />
        <path d="M3.75 7.25V5.5h7l1.5 1.75" />
      </>
    ),
    collections: (
      <>
        <path d="M5 5.25h13.5M5 9.75h13.5M5 14.25h8.5M5 18.75h8.5" />
        <path d="M3.75 3.75h16.5v17H3.75z" />
      </>
    ),
  };

  return (
    <svg
      className={styles.navIcon}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const searchParams = useSearchParams();
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const restoreMenuFocus = useRef(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const active = activeDestination(pathname);
  const breadcrumb = sectionTitles[pathname] ?? (
    pathname.startsWith("/corpus/") ? "Documento del repositorio"
    : pathname.startsWith("/digesto/") ? "Colección de Digesto"
    : pathname.startsWith("/evolucion/guardada/") ? "Evolución guardada"
    : breadcrumbLabel(active)
  );
  const hasWorkContext = ["spaces", "personal", "collections"].includes(
    active ?? "",
  );
  const currentQuery = searchParams.toString();
  const contextualReturn = hasWorkContext
    ? `${pathname}${currentQuery ? `?${currentQuery}` : ""}`
    : null;
  const roleDestinations = mainDestinations.map((item) => {
    if (item.key !== "jurisprudencia") return item;
    const searchPath = item.href;
    const href = contextualReturn
      ? `${searchPath}${searchPath.includes("?") ? "&" : "?"}returnTo=${encodeURIComponent(contextualReturn)}`
      : searchPath;
    return { ...item, href };
  });

  useEffect(() => {
    const closeAfterHistoryNavigation = () => setMenuOpen(false);
    window.addEventListener("popstate", closeAfterHistoryNavigation);
    return () =>
      window.removeEventListener("popstate", closeAfterHistoryNavigation);
  }, []);

  useLayoutEffect(() => {
    if (!menuOpen) {
      if (restoreMenuFocus.current) menuButtonRef.current?.focus({ preventScroll: true });
      restoreMenuFocus.current = false;
      return;
    }
    restoreMenuFocus.current = true;
    const sidebar = sidebarRef.current;
    const desktop = window.matchMedia("(min-width: 981px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setMenuOpen(false);
    };
    // Set focus as soon as the drawer opens. A delayed paint should never leave
    // keyboard users behind the overlay, or move them after they started tabbing.
    const focusFirst = () => {
      if (!sidebar?.contains(document.activeElement)) {
        sidebar?.querySelector<HTMLElement>("#galilei-primary-navigation a")?.focus({ preventScroll: true });
      }
    };
    if (sidebar) sidebar.scrollTop = 0;
    focusFirst();
    const frame = window.requestAnimationFrame(focusFirst);
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
      if (event.key !== "Tab" || !sidebar) return;
      // WebKit can omit links from the default Tab sequence. Include every
      // visible destination in both directions while the drawer is open.
      const links = Array.from(
        sidebar.querySelectorAll<HTMLElement>("a[href],button:enabled"),
      ).filter((item) => item.getClientRects().length > 0);
      if (!links.length || event.altKey || event.ctrlKey || event.metaKey) return;
      const current = links.findIndex((item) => item === document.activeElement);
      const start = current < 0 && event.shiftKey ? 0 : current;
      const next = (start + (event.shiftKey ? -1 : 1) + links.length) % links.length;
      event.preventDefault();
      links[next]?.focus();
    };
    desktop.addEventListener("change", closeOnDesktop);
    window.addEventListener("keydown", handleKey);
    return () => {
      window.cancelAnimationFrame(frame);
      desktop.removeEventListener("change", closeOnDesktop);
      window.removeEventListener("keydown", handleKey);
    };
  }, [menuOpen]);

  return (
    <div className={styles.appShell}>
      {menuOpen ? (
        <button
          className={styles.drawerBackdrop}
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => setMenuOpen(false)}
        />
      ) : null}
      <aside
        ref={sidebarRef}
        aria-label="Navegación de Galilei"
        className={`${styles.sidebar} ${menuOpen ? styles.sidebarOpen : ""}`}
      >
        <Link
          className={styles.brand}
          href="/galilei"
          title="Ir al inicio de Galilei"
          onClick={() => setMenuOpen(false)}
        >
          <strong>Galilei</strong>
          <span>Jurisprudencia · Mi Sala / Juzgado · Mis documentos</span>
        </Link>

        {menuOpen ? (
          <button
            type="button"
            className={styles.closeMenu}
            onClick={() => setMenuOpen(false)}
          >
            Cerrar menú
          </button>
        ) : null}
        <nav
          id="galilei-primary-navigation"
          className={styles.nav}
          aria-label="Navegación principal"
        >
          <p className={styles.navSectionLabel}>TRABAJO</p>
          {roleDestinations.map((item) => {
            const isActive = active === item.key;
            return (
              <Link
                key={item.key}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                aria-current={isActive ? "page" : undefined}
                className={cn(styles.navLink, isActive && styles.navLinkActive)}
              >
                <NavigationIcon name={item.icon} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className={styles.sidebarFooter}>
          {user?.rol.nombre === "DIGESTO" ? (
            <nav className={styles.managementNav} aria-label="Gestión">
              <p className={styles.footerSectionLabel}>GESTIÓN</p>
              <Link
                className={styles.footerLink}
                href="/digesto"
                onClick={() => setMenuOpen(false)}
              >
                Digesto
              </Link>
            </nav>
          ) : null}
          {user?.rol.nombre === "ADMIN" ||
          ["OPERADOR", "JURISPRUDENCIA", "REVISOR"].includes(
            user?.rol.nombre ?? "",
          ) ? (
            <nav className={styles.managementNav} aria-label="Gestión">
              <p className={styles.footerSectionLabel}>GESTIÓN</p>
              {user?.rol.nombre === "ADMIN" ||
              user?.rol.nombre === "OPERADOR" ? (
                <>
                  <Link
                    className={styles.footerLink}
                    href="/dashboard"
                    onClick={() => setMenuOpen(false)}
                  >
                    Panel técnico
                  </Link>
                </>
              ) : null}
              {user?.rol.nombre === "ADMIN" ? (
                <>
                  <Link
                    className={styles.footerLink}
                    href="/admin/logs"
                    onClick={() => setMenuOpen(false)}
                  >
                    Registros
                  </Link>
                  <Link
                    className={styles.footerLink}
                    href="/admin/usuarios"
                    onClick={() => setMenuOpen(false)}
                  >
                    Usuarios
                  </Link>
                  <Link
                    className={styles.footerLink}
                    href="/admin/reportes-problemas"
                    onClick={() => setMenuOpen(false)}
                  >
                    Problemas reportados
                  </Link>
                </>
              ) : null}
              <Link
                className={styles.footerLink}
                href="/jurisprudencia/ingreso"
                onClick={() => setMenuOpen(false)}
              >
                Ingreso de jurisprudencia
              </Link>
              {["ADMIN", "OPERADOR", "JURISPRUDENCIA"].includes(
                user?.rol.nombre ?? "",
              ) ? (
                <Link
                  className={styles.footerLink}
                  href="/busquedas-guardadas"
                  onClick={() => setMenuOpen(false)}
                >
                  Búsquedas guardadas
                </Link>
              ) : null}
              {["JURISPRUDENCIA", "REVISOR"].includes(user?.rol.nombre ?? "") ? (
                <Link
                  className={styles.footerLink}
                  href="/corpus"
                  onClick={() => setMenuOpen(false)}
                >
                  Documentos del repositorio
                </Link>
              ) : null}
              {user?.rol.nombre === "JURISPRUDENCIA" ? (
                <>
                  <Link
                    className={styles.footerLink}
                    href="/sentencias/carga-rapida"
                    onClick={() => setMenuOpen(false)}
                  >
                    Carga rápida de fallos
                  </Link>
                  <Link
                    className={styles.footerLink}
                    href="/sumarios"
                    onClick={() => setMenuOpen(false)}
                  >
                    Sumarios
                  </Link>
                </>
              ) : null}
              <Link
                className={styles.footerLink}
                href="/citas-pendientes"
                onClick={() => setMenuOpen(false)}
              >
                Revisión de citas
              </Link>
              <Link
                className={styles.footerLink}
                href="/admin/jurisprudencia/ocr"
                onClick={() => setMenuOpen(false)}
              >
                Revisión de OCR
              </Link>
            </nav>
          ) : null}
          <div className={styles.accountGroup}>
            <p className={styles.footerSectionLabel}>CUENTA</p>
            <div className={styles.accountIdentity}>
              {user ? (
                <span className={styles.accountAvatar} aria-hidden="true">
                  {accountInitials(user.nombre, user.apellido)}
                </span>
              ) : null}
              <strong className={styles.accountName}>
                {user
                  ? `${user.nombre} ${user.apellido ?? ""}`.trim()
                  : "Sesión activa"}
              </strong>
            </div>
            <Link
              className={styles.footerLink}
              href="/perfil"
              onClick={() => setMenuOpen(false)}
            >
              Mi perfil
            </Link>
            <Link
              className={styles.footerLink}
              href="/reportar-problema"
              onClick={() => setMenuOpen(false)}
            >
              Reportar un problema
            </Link>
            <Button
              variant="secondary"
              onClick={() => {
                setMenuOpen(false);
                logout();
              }}
            >
              Cerrar sesión
            </Button>
          </div>
        </div>
      </aside>

      <div className={styles.main}>
        <header className={styles.topbar}>
          <button
            ref={menuButtonRef}
            className={styles.menuButton}
            type="button"
            aria-label={menuOpen ? "Cerrar navegación, menú" : "Abrir navegación, menú"}
            aria-expanded={menuOpen}
            aria-controls="galilei-primary-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <LineIcon name="menu" className={styles.menuIcon} />
            <span>Menú</span>
          </button>
          <nav className={styles.breadcrumbs} aria-label="Migas de pan" inert={menuOpen}>
            <Link href="/galilei">Galilei</Link>
            {breadcrumb ? (
              <>
                <span aria-hidden="true">›</span>
                <span aria-current="page">{breadcrumb}</span>
              </>
            ) : null}
          </nav>
          <strong className={styles.userName}>
            {user?.nombre} {user?.apellido ?? ""}
          </strong>
        </header>
        <main className={styles.content} inert={menuOpen}>
          <ComparisonTray />
          <EvolutionTray />
          {children}
        </main>
      </div>
    </div>
  );
}
