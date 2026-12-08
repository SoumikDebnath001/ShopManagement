import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { authApi, setSessionExpiredHandler } from '@/lib/api';
import { loadStoredSession } from '@/lib/token-storage';
import type { Role, Session, User } from '@/types/auth';

type AuthContextValue = {
  session: Session | null;
  isLoading: boolean;
  signIn: (role: Role, username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  signOutEverywhere: () => Promise<void>;
  /** Replace the signed-in user's details after a profile update. */
  updateUser: (user: User) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Restore the previous session (if any) on launch.
  useEffect(() => {
    setSessionExpiredHandler(() => setSession(null));
    (async () => {
      try {
        const stored = await loadStoredSession();
        if (stored) {
          const me = await authApi.restore(stored.role, stored.refreshToken);
          if (me) setSession({ role: me.role, user: me.user });
        }
      } catch {
        // Offline or server down: fall back to the login screen.
      } finally {
        setIsLoading(false);
      }
    })();
    return () => setSessionExpiredHandler(null);
  }, []);

  const signIn = useCallback(async (role: Role, username: string, password: string) => {
    const data = await authApi.login(role, username, password);
    setSession({ role: data.role, user: data.user });
  }, []);

  const signOut = useCallback(async () => {
    await authApi.logout();
    setSession(null);
  }, []);

  const signOutEverywhere = useCallback(async () => {
    await authApi.logoutAll();
    setSession(null);
  }, []);

  const updateUser = useCallback((user: User) => {
    setSession((s) => (s ? { ...s, user } : s));
  }, []);

  const value = useMemo(
    () => ({ session, isLoading, signIn, signOut, signOutEverywhere, updateUser }),
    [session, isLoading, signIn, signOut, signOutEverywhere, updateUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
