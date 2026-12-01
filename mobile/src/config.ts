import { getPrefs, savePrefs } from './prefs/prefs';

// The server address is chosen INSIDE the app (login screen -> "Server"), so one APK works on any Wi-Fi.
// DEFAULT_API_URL is only the first-launch suggestion. Format: http://<PC IPv4>:5000/api
export const DEFAULT_API_URL = 'http://192.168.0.105:5000/api';

/** Normalises what a person typed: adds http://, :5000 when no port on a bare IP, and the /api suffix.
 *  Parsed by hand: React Native's URL polyfill does not implement hostname/port/pathname. */
export function normaliseServerUrl(input: string): string | null {
  const m = input.trim().match(/^(?:(https?):\/\/)?([A-Za-z0-9.-]+)(?::(\d{1,5}))?(\/[^\s?#]*)?$/i);
  if (!m) return null;
  const [, proto = 'http', host, portIn, pathIn = ''] = m;
  if (!host || host.startsWith('.') || host.endsWith('.')) return null;
  const isBareIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
  const scheme = proto.toLowerCase();
  const port = portIn || (isBareIp && scheme === 'http' ? '5000' : '');
  let path = pathIn.replace(/\/+$/, '');
  if (!/\/api$/.test(path)) path = `${path}/api`;
  return `${scheme}://${host}${port ? `:${port}` : ''}${path}`;
}

export const getApiBaseUrl = () => getPrefs().serverUrl || DEFAULT_API_URL;
export async function setApiBaseUrl(url: string) { await savePrefs({ serverUrl: url }); }
