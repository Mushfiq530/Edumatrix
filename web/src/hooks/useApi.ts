import { useCallback, useEffect, useState } from 'react';
import { apiMessageLocalized } from '../api/client';
import { useI18n } from '../lib/i18n';

export function useApi<T>(loader: () => Promise<T>, deps: unknown[] = []) {
  const { lang } = useI18n();
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => { setLoading(true); setError(null); try { setData(await loader()); } catch (reason) { setError(apiMessageLocalized(reason, lang)); } finally { setLoading(false); } }, [...deps, lang]);
  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => { const onFocus = () => { void loader().then(setData).catch(() => undefined); }; window.addEventListener('focus', onFocus); return () => window.removeEventListener('focus', onFocus); }, deps);
  return { data, loading, error, reload, setData };
}
