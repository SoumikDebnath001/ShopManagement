import type { Role } from '@/types/auth';

// Web fallback for development only: expo-secure-store has no web implementation.
const KEY = 'shop.session';

export type StoredSession = { role: Role; refreshToken: string };

export async function loadStoredSession(): Promise<StoredSession | null> {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    return null;
  }
}

export async function saveStoredSession(session: StoredSession) {
  globalThis.localStorage?.setItem(KEY, JSON.stringify(session));
}

export async function clearStoredSession() {
  globalThis.localStorage?.removeItem(KEY);
}
