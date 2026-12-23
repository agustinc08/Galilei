import type { AuthUser } from '@/types/auth';

const USER_KEY = 'jurisprudencia_user';
const AUTH_NOTICE_KEY = 'jurisprudencia_auth_notice';
export const sessionRevisionKey = 'jurisprudencia_session_revision';

export function signalSessionChange() {
  const nonce = crypto.getRandomValues(new Uint32Array(4)).join('-');
  localStorage.setItem(sessionRevisionKey, nonce);
}
const LEGACY_AUTH_KEYS = [
  'jurisprudencia_token',
  'token',
  'accessToken',
  'auth_token',
  'jurisprudenciaToken',
];

export function getCurrentUser() {
  if (typeof window === 'undefined') {
    return null;
  }

  const raw = localStorage.getItem(USER_KEY);
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    localStorage.removeItem(USER_KEY);
    return null;
  }
}

export function setCurrentUser(user: AuthUser) {
  if (typeof window === 'undefined') {
    return;
  }

  clearLegacyAuthKeys();
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuth() {
  if (typeof window === 'undefined') {
    return;
  }

  localStorage.removeItem(USER_KEY);
  clearLegacyAuthKeys();
}

export function clearLegacyAuthKeys() {
  for (const key of LEGACY_AUTH_KEYS) {
    localStorage.removeItem(key);
  }
}

export function setAuthNotice(message: string) {
  if (typeof window === 'undefined') {
    return;
  }

  localStorage.setItem(AUTH_NOTICE_KEY, message);
}

export function consumeAuthNotice() {
  if (typeof window === 'undefined') {
    return null;
  }

  const value = localStorage.getItem(AUTH_NOTICE_KEY);
  if (!value) {
    return null;
  }

  localStorage.removeItem(AUTH_NOTICE_KEY);
  return value;
}
