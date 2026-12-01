import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, clearTokens, isSessionRejection, loadTokens, saveTokens, setSessionExpiredHandler } from '../api/client';
import { Account, Auth } from '../api/endpoints';
import type { User } from '../api/types';
import { disablePush, enablePush, forgetPush } from '../push/push';

interface Ctx {
  user: User | null; booting: boolean;
  /** Set when the server could not be reached at launch; saved tokens are kept so the user can retry. */
  bootError: boolean; retryBoot: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Re-reads role/status from the server (e.g. after a teacher application is approved). */
  refreshSession: () => Promise<void>;
  /** Stores the new token pair returned by a password change. */
  applySession: (r: { token: string; refreshToken: string; user: User }) => Promise<void>;
  /** Deletes the account on the server (password re-checked there), then ends the local session. */
  deleteAccount: (password: string) => Promise<void>;
}
const AuthCtx = createContext<Ctx>(null as unknown as Ctx);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState(false);

  // Unregister the device first (needs the still-valid access token), then drop the session.
  const signOut = useCallback(async () => { await disablePush(); await clearTokens(); setUser(null); }, []);

  const refreshSession = useCallback(async () => {
    const t = await loadTokens();
    if (!t) return setUser(null);
    try {
      const res = await api.post<{ token: string; user: User }>('/auth/refresh', { refreshToken: t.refreshToken });
      await saveTokens({ token: res.data.token, refreshToken: t.refreshToken });
      setUser(res.data.user);
    } catch (e) {
      // Only a definite rejection (expired/invalid token, blocked account) ends the session.
      // A network error must NOT wipe the saved tokens - the user is just offline.
      if (isSessionRejection(e)) { await clearTokens(); setUser(null); }
      throw e;
    }
  }, []);

  const boot = useCallback(() => {
    setBootError(false); setBooting(true);
    refreshSession()
      .catch((e) => { if (!isSessionRejection(e)) setBootError(true); })
      .finally(() => setBooting(false));
  }, [refreshSession]);

  useEffect(() => {
    setSessionExpiredHandler(() => setUser(null));
    boot();
  }, [boot]);

  // Register for push whenever someone is signed in (login, register, or session restore); when the
  // session ends by itself (expired refresh) the server call would fail, so just drop local state.
  useEffect(() => { if (user?.id) enablePush(); else forgetPush(); }, [user?.id]);

  const signIn = async (email: string, password: string) => {
    const r = await Auth.login(email.trim(), password);
    await saveTokens({ token: r.token, refreshToken: r.refreshToken });
    setUser(r.user);
  };
  const signUp = async (name: string, email: string, password: string) => {
    const r = await Auth.register(name.trim(), email.trim(), password);
    await saveTokens({ token: r.token, refreshToken: r.refreshToken });
    setUser(r.user);
  };

  const applySession = async (r: { token: string; refreshToken: string; user: User }) => {
    await saveTokens({ token: r.token, refreshToken: r.refreshToken });
    setUser(r.user);
  };
  // The server erases this device's push token with the account, so only local state is cleared.
  const deleteAccount = async (password: string) => {
    await Account.remove(password);
    await clearTokens();
    setUser(null);
  };

  return <AuthCtx.Provider value={{ user, booting, bootError, retryBoot: boot, signIn, signUp, signOut, refreshSession, applySession, deleteAccount }}>{children}</AuthCtx.Provider>;
}
