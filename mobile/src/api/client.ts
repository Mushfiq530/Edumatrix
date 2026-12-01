import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import * as Keychain from 'react-native-keychain';
import { getApiBaseUrl } from '../config';
import { withTimeout } from '../utils/timeout';

// ADR-006: Keychain holds ONLY the two JWTs. No business data is ever cached on the device.
const SERVICE = 'edumatrix.tokens';
export interface Tokens { token: string; refreshToken: string }

let memory: Tokens | null = null;
let onSessionExpired: () => void = () => {};
export const setSessionExpiredHandler = (fn: () => void) => { onSessionExpired = fn; };

export async function loadTokens(): Promise<Tokens | null> {
  try {
    const saved = await withTimeout(Keychain.getGenericPassword({ service: SERVICE }), 4000, false as const);
    memory = saved ? (JSON.parse(saved.password) as Tokens) : null;
  } catch { memory = null; }
  return memory;
}
export async function saveTokens(t: Tokens) {
  memory = t;
  try { await withTimeout(Keychain.setGenericPassword('session', JSON.stringify(t), { service: SERVICE }), 4000, false as const); } catch { /* stay signed in for this run */ }
}
export async function clearTokens() {
  memory = null;
  try { await withTimeout(Keychain.resetGenericPassword({ service: SERVICE }), 4000, false as const); } catch { /* ignore */ }
}

export const api = axios.create({ timeout: 15000 });

// The base URL is read per request, so changing the server in the app takes effect immediately.
api.interceptors.request.use((cfg: InternalAxiosRequestConfig) => {
  cfg.baseURL = getApiBaseUrl();
  if (memory?.token) cfg.headers.set('Authorization', `Bearer ${memory.token}`);
  return cfg;
});

/** True only for a DEFINITE server rejection of the session (expired/invalid refresh token, blocked
 *  account). Offline, timeouts, 5xx and 429 are NOT rejections: the saved tokens are still good. */
export const isSessionRejection = (e: unknown) => { const c = statusOf(e); return c === 401 || c === 403; };

// One shared refresh at a time, so parallel 401s do not all hit /auth/refresh.
// Resolves to the new access token, or null when the session is definitely over. THROWS on a
// transient failure so the caller keeps the tokens (the user is just offline / the server hiccuped).
let refreshing: Promise<string | null> | null = null;
async function refreshAccessToken(): Promise<string | null> {
  const started = memory;
  if (!started?.refreshToken) return null;
  let token: string;
  try {
    const res = await axios.post(`${getApiBaseUrl()}/auth/refresh`, { refreshToken: started.refreshToken }, { timeout: 15000 });
    token = res.data.token as string;
  } catch (e) {
    if (isSessionRejection(e)) return null;
    throw e;
  }
  // Signed out (or signed in as someone else) while the request was in flight: never write
  // tokens for a session that no longer exists - that would silently sign the user back in.
  if (memory !== started) return null;
  await saveTokens({ token, refreshToken: started.refreshToken });
  return token;
}

api.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    const cfg = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined;
    const isAuthCall = cfg?.url?.startsWith('/auth/');
    if (error.response?.status === 401 && cfg && !cfg._retried && !isAuthCall && memory) {
      cfg._retried = true;
      const started = memory;
      refreshing = refreshing ?? refreshAccessToken().finally(() => { refreshing = null; });
      let fresh: string | null;
      try {
        fresh = await refreshing;
      } catch (refreshError) {
        // Transient (offline / timeout / 5xx / 429): keep the session and report the real problem.
        return Promise.reject(refreshError);
      }
      if (fresh) {
        cfg.headers.set('Authorization', `Bearer ${fresh}`);
        return api(cfg);
      }
      // Definite rejection. Only end the session if it is still the one that failed.
      if (memory === started) {
        await clearTokens();
        onSessionExpired();
      }
    }
    return Promise.reject(error);
  },
);

/** Human-readable message from the API's { success:false, message } shape. */
export function errorMessage(e: unknown): string {
  const err = e as AxiosError<{ message?: string }>;
  if (err.response?.data?.message) return err.response.data.message;
  if (err.code === 'ECONNABORTED' || err.message === 'Network Error') return 'Cannot reach the server. Check your connection.';
  return 'Something went wrong. Please try again.';
}
/** Quick reachability check for the server-address screen (public endpoint, no token). */
export async function pingServer(baseUrl: string): Promise<boolean> {
  try { await axios.get(`${baseUrl}/courses/categories`, { timeout: 6000 }); return true; } catch { return false; }
}
export const statusOf = (e: unknown) => (e as AxiosError).response?.status;
