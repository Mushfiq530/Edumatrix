import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Role, User } from '../api/types';
import { apiMessage, clearSession, getRefreshToken, refreshAccessToken, setAccessToken, setRefreshToken } from '../api/client';
import { authApi } from '../api/endpoints';

interface AuthValue { user: User | null; booting: boolean; authError: string | null; login: (email: string, password: string) => Promise<void>; register: (name: string, email: string, password: string) => Promise<void>; logout: () => void; refreshRole: () => Promise<void>; }
const AuthContext = createContext<AuthValue>({ user: null, booting: true, authError: null, login: async () => undefined, register: async () => undefined, logout: () => undefined, refreshRole: async () => undefined });
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  useEffect(() => {
    const restore = async () => {
      if (!getRefreshToken()) { setBooting(false); return; }
      try { const session = await refreshAccessToken(); setUser(session.user); } catch (error) { setAuthError(apiMessage(error, 'Could not restore your session.')); } finally { setBooting(false); }
    };
    void restore();
  }, []);
  const complete = (session: { token: string; refreshToken?: string; user: User }) => { setAccessToken(session.token); if (session.refreshToken) setRefreshToken(session.refreshToken); setUser(session.user); setAuthError(null); };
  const login = async (email: string, password: string) => complete(await authApi.login({ email, password }));
  const register = async (name: string, email: string, password: string) => complete(await authApi.register({ name, email, password }));
  const logout = () => { clearSession(); setUser(null); };
  const refreshRole = async () => { const session = await refreshAccessToken(); setUser(session.user); };
  const value = useMemo(() => ({ user, booting, authError, login, register, logout, refreshRole }), [user, booting, authError]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);

interface ThemeValue { theme: 'light' | 'dark'; toggleTheme: () => void; }
const ThemeContext = createContext<ThemeValue>({ theme: 'light', toggleTheme: () => undefined });
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  const toggleTheme = () => setTheme((current) => current === 'light' ? 'dark' : 'light');
  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}
export const useTheme = () => useContext(ThemeContext);
export const roleLabel = (role: Role) => role.charAt(0).toUpperCase() + role.slice(1);
