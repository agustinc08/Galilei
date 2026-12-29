'use client';

import { usePathname, useRouter } from '@/lib/router-compat';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { api, ApiError } from '@/lib/api';
import {
  consumeAuthNotice,
  clearAuth,
  clearLegacyAuthKeys,
  setCurrentUser,
  setAuthNotice,
  sessionRevisionKey,
  signalSessionChange,
} from '@/lib/auth';
import type {
  AuthUser,
  ChangePasswordPayload,
  LoginPayload,
  LoginResponse,
} from '@/types/auth';
import type { ApiResponse } from '@/types/common';

type AuthNotice = { variant: 'error' | 'success'; message: string };

type AuthContextValue = {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  authNotice: AuthNotice | null;
  login: (payload: LoginPayload) => Promise<void>;
  logout: () => Promise<void>;
  hydrate: () => Promise<AuthUser | null>;
  refreshUser: () => Promise<AuthUser | null>;
  changeContraseña: (payload: ChangePasswordPayload) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<AuthUser | null>(null);
  const sessionRevision = useRef(0);
  const [isLoading, setIsLoading] = useState(true);
  const [authNotice, setAuthNoticeState] = useState<AuthNotice | null>(null);

  const clearSession = useCallback((notice: AuthNotice | null = null) => {
    sessionRevision.current += 1;
    clearAuth();
    signalSessionChange();
    setUser(null);
    setAuthNoticeState(notice);
    router.replace('/login');
  }, [router]);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout', {});
    } catch {
      setAuthNotice('Se cerró la sesión en este navegador. No pudimos confirmar la revocación en el servidor.');
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const refreshUser = useCallback(async () => {
    const revision = ++sessionRevision.current;
    clearLegacyAuthKeys();
    try {
      const currentUser = await api.get<AuthUser>('/auth/me', { quietUnauthorized: true });
      if (revision !== sessionRevision.current) return null;
      if (!currentUser?.rol?.nombre || !Number.isInteger(currentUser.id) || currentUser.id < 1) {
        clearAuth();
        setUser(null);
        return null;
      }
      setCurrentUser(currentUser);
      setUser(currentUser);
      return currentUser;
    } catch {
      if (revision === sessionRevision.current) setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    const listener = (event: StorageEvent) => {
      if (event.storageArea === window.localStorage && event.key === sessionRevisionKey) {
        setUser(null);
        setIsLoading(true);
        void refreshUser().finally(() => setIsLoading(false));
      }
    };
    window.addEventListener('storage', listener);
    return () => window.removeEventListener('storage', listener);
  }, [refreshUser]);

  useEffect(() => {
    let active = true;

    const bootstrap = async () => {
      try {
        const notice = consumeAuthNotice();
        setAuthNoticeState(notice ? { variant: 'error', message: notice } : null);
        await refreshUser();
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    // Do not start a second request or consume the one-time notice on a discarded mount.
    queueMicrotask(() => {
      if (active) void bootstrap();
    });

    return () => {
      active = false;
    };
  }, [refreshUser]);

  useEffect(() => {
    const handler = () => {
      const notice = consumeAuthNotice();
      clearAuth();
      setUser(null);
      setAuthNoticeState({ variant: 'error', message: notice ?? 'Sesión expirada. Iniciá sesión nuevamente.' });
      if (pathname !== '/login') {
        router.replace('/login');
      }
    };

    window.addEventListener('auth:unauthorized', handler);
    return () => window.removeEventListener('auth:unauthorized', handler);
  }, [pathname, router]);

  useEffect(() => {
    if (isLoading) {
      return;
    }

    const isProtectedRoute =
      pathname.startsWith('/dashboard') ||
      pathname.startsWith('/sentencias') ||
      pathname.startsWith('/sumarios') ||
      pathname.startsWith('/archivos') ||
      pathname.startsWith('/estadisticas') ||
      pathname.startsWith('/favoritos') ||
      pathname.startsWith('/busquedas-guardadas') ||
      pathname.startsWith('/busqueda-avanzada') ||
      pathname.startsWith('/busqueda') ||
      pathname.startsWith('/citas-pendientes') ||
      pathname.startsWith('/jurisprudencia') ||
      pathname.startsWith('/galilei') ||
      pathname.startsWith('/evolucion/guardada') ||
      pathname.startsWith('/colecciones') ||
      pathname.startsWith('/corpus') ||
      pathname.startsWith('/perfil') ||
      pathname.startsWith('/reportar-problema') ||
      pathname.startsWith('/institutos-juridicos') ||
      pathname.startsWith('/normas') ||
      pathname.startsWith('/admin');
    const isNewProtectedRoute =
      pathname.startsWith('/digesto') ||
      pathname.startsWith('/documentos') ||
      pathname.startsWith('/revision') ||
      pathname.startsWith('/spaces') ||
      pathname.startsWith('/personal');

    if (!user && (isProtectedRoute || isNewProtectedRoute)) {
      setAuthNotice('Debés iniciar sesión para continuar.');
      router.replace('/login');
      return;
    }

    if (user && pathname === '/login') {
      router.replace(landingForRole());
    }
  }, [isLoading, pathname, router, user]);

  const login = useCallback(
    async (payload: LoginPayload) => {
      const response = await api.post<LoginResponse>('/auth/login', payload, {
        skipAuth: true,
        browserLogin: true,
      });

      if (!response.user) {
        throw new ApiError('Respuesta de login invalida: falta el usuario.', 0);
      }

      sessionRevision.current += 1;
      signalSessionChange();
      setCurrentUser(response.user);
      setUser(response.user);
      setAuthNoticeState(null);
      setIsLoading(false);
      router.replace(landingForRole());
    },
    [router],
  );

  const changeContraseña = useCallback(
    async (payload: ChangePasswordPayload) => {
      await api.post<ApiResponse<{ message: string }>>(
        '/auth/change-password',
        payload,
      );
      clearSession({ variant: 'success', message: 'Contraseña actualizada correctamente.' });
    },
    [clearSession],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      authNotice,
      login,
      logout,
      hydrate: refreshUser,
      refreshUser,
      changeContraseña,
    }),
    [authNotice, changeContraseña, isLoading, login, logout, refreshUser, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function landingForRole() {
  return '/galilei';
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe usarse dentro de AuthProvider');
  }

  return context;
}
