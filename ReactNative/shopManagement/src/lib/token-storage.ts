import * as SecureStore from 'expo-secure-store';

import type { Role } from '@/types/auth';

// The refresh token lives in the iOS Keychain / Android Keystore.
// The short-lived access token is kept in memory only (see lib/api.ts).
const REFRESH_KEY = 'shop.refreshToken';
const ROLE_KEY = 'shop.role';

export type StoredSession = { role: Role; refreshToken: string };

export async function loadStoredSession(): Promise<StoredSession | null> {
  const [role, refreshToken] = await Promise.all([
    SecureStore.getItemAsync(ROLE_KEY),
    SecureStore.getItemAsync(REFRESH_KEY),
  ]);
  if ((role === 'admin' || role === 'employee') && refreshToken) return { role, refreshToken };
  return null;
}

export async function saveStoredSession({ role, refreshToken }: StoredSession) {
  await Promise.all([
    SecureStore.setItemAsync(ROLE_KEY, role),
    SecureStore.setItemAsync(REFRESH_KEY, refreshToken),
  ]);
}

export async function clearStoredSession() {
  await Promise.all([SecureStore.deleteItemAsync(ROLE_KEY), SecureStore.deleteItemAsync(REFRESH_KEY)]);
}
