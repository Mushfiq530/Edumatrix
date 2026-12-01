import * as Keychain from 'react-native-keychain';
import { withTimeout } from '../utils/timeout';

// Device preferences only (server address, language, theme). ADR-006 still holds: no business data is
// stored on the phone - these are UI/config settings, kept in their own Keychain entry next to the JWTs.
const SERVICE = 'edumatrix.prefs';
export type ThemeMode = 'system' | 'light' | 'dark';
export interface Prefs { serverUrl?: string; lang?: 'en' | 'bn'; theme?: ThemeMode; onboarded?: boolean }

let cache: Prefs = {};
export async function loadPrefs(): Promise<Prefs> {
  try {
    const saved = await withTimeout(Keychain.getGenericPassword({ service: SERVICE }), 3000, false as const);
    cache = saved ? (JSON.parse(saved.password) as Prefs) : {};
  } catch { cache = {}; }
  return cache;
}
export const getPrefs = () => cache;
export async function savePrefs(patch: Partial<Prefs>) {
  cache = { ...cache, ...patch };
  try { await withTimeout(Keychain.setGenericPassword('prefs', JSON.stringify(cache), { service: SERVICE }), 3000, false as const); } catch { /* keep in memory */ }
}