import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import type { RefreshSession } from './types';

const configured = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
export const apiConfigured = /\/api$/i.test(configured);
export const apiNotice = apiConfigured ? null : 'API setup required. Set VITE_API_BASE_URL to your API address ending in /api, then reload.';
// No withCredentials: the backend uses wildcard CORS and Bearer tokens.
export const api = axios.create({ baseURL: configured || '/__edumatrix_api_not_configured__', timeout: 18000, headers: { 'Content-Type': 'application/json' } });

let accessToken: string | null = null;
let refreshPromise: Promise<RefreshSession> | null = null;

export const setAccessToken = (token: string | null) => { accessToken = token; };
export const getRefreshToken = () => localStorage.getItem('refreshToken');
export const setRefreshToken = (token: string) => localStorage.setItem('refreshToken', token);
export const clearRefreshToken = () => localStorage.removeItem('refreshToken');
export const clearSession = () => { accessToken = null; clearRefreshToken(); };

/** Unwraps both `{ data: X }` and direct `X` payloads. */
export const unwrap = <T,>(body: unknown): T => {
  const b = body as { data?: unknown } | null;
  return (b && typeof b === 'object' && 'data' in b ? b.data : body) as T;
};

/** One shared in-flight refresh. Signs out ONLY on 401/403, never on network/5xx. */
export const refreshAccessToken = (): Promise<RefreshSession> => {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return Promise.reject(new Error('No refresh token'));
  if (!refreshPromise) {
    refreshPromise = axios.post(`${configured}/auth/refresh`, { refreshToken }, { timeout: 18000 })
      .then((res) => {
        const session = unwrap<RefreshSession & { refreshToken?: string }>(res.data);
        setAccessToken(session.token);
        if (session.refreshToken) setRefreshToken(session.refreshToken);
        return session;
      })
      .catch((error: AxiosError) => {
        const status = error.response?.status;
        if (status === 401 || status === 403) clearSession();
        throw error;
      })
      .finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
};

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use((r) => r, async (error: AxiosError<{ message?: string }>) => {
  const config = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
  const expired = error.response?.status === 401 && (error.response.data?.message || '').toLowerCase().includes('token expired');
  if (!config || !expired || config._retry || !getRefreshToken() || String(config.url).includes('/auth/refresh')) return Promise.reject(error);
  config._retry = true;
  try { await refreshAccessToken(); return api(config); } catch (refreshError) { return Promise.reject(refreshError); }
});

const fallbacks: Record<number, string> = {
  400: 'Please check the information and try again.',
  401: 'Please sign in to continue.',
  402: 'Paid courses are coming soon.',
  403: 'You do not have permission for this action, or the account is blocked.',
  404: 'This item could not be found.',
  409: 'This already exists or conflicts with an existing record.',
  413: 'That content is too large.',
};

export const apiMessage = (error: unknown, fallback = 'Something went wrong. Please try again.') => {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const serverMessage = (error.response?.data as { message?: string } | undefined)?.message;
    if (status === 429) {
      const wait = Number(error.response?.headers?.['retry-after']);
      return Number.isFinite(wait) && wait > 0 ? `Too many requests. Please wait ${Math.ceil(wait)} seconds and try again.` : 'Too many requests. Please wait a little and try again.';
    }
    if (status === 402) return 'Paid courses are coming soon.';
    if (serverMessage) return serverMessage;
    if (!apiConfigured) return apiNotice as string;
    if (!error.response) return 'EduMatrix API is unreachable. Check your connection, then retry.';
    return (status && fallbacks[status]) || (status && status >= 500 ? `Server error (${status}). Please retry.` : fallback);
  }
  return error instanceof Error ? error.message : fallback;
};

export const apiMessageLocalized = (error: unknown, lang: 'en' | 'bn', fallback = 'Something went wrong. Please try again.') => {
  if (axios.isAxiosError(error) && error.response?.status === 429) {
    const wait = Number(error.response.headers?.['retry-after']);
    if (lang === 'bn') return Number.isFinite(wait) && wait > 0 ? `অনেক অনুরোধ হয়েছে। ${Math.ceil(wait)} সেকেন্ড অপেক্ষা করে আবার চেষ্টা করুন।` : 'অনেক অনুরোধ হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।';
    return Number.isFinite(wait) && wait > 0 ? `Too many requests. Please wait ${Math.ceil(wait)} seconds and try again.` : 'Too many requests. Please wait a little and try again.';
  }
  return apiMessage(error, fallback);
};
