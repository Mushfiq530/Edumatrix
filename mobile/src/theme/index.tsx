import React, { createContext, useContext, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import { dark, light, Palette } from './palette';
import { getPrefs, savePrefs, ThemeMode } from '../prefs/prefs';
export { radius, space } from './palette';
export type { Palette } from './palette';

interface ThemeCtx { c: Palette; mode: ThemeMode; setMode: (m: ThemeMode) => void }
const Ctx = createContext<ThemeCtx>({ c: light, mode: 'system', setMode: () => undefined });

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>(getPrefs().theme ?? 'system');
  const isDark = mode === 'dark' || (mode === 'system' && system === 'dark');
  const value = useMemo(() => ({
    c: isDark ? dark : light,
    mode,
    setMode: (m: ThemeMode) => { setModeState(m); savePrefs({ theme: m }); },
  }), [isDark, mode]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useTheme = () => useContext(Ctx);
export const useColors = () => useContext(Ctx).c;

// Android picks a custom font by file name, so each weight is its own family.
export const fonts = {
  en: { 400: 'PlusJakartaSans_400Regular', 600: 'PlusJakartaSans_600SemiBold', 700: 'PlusJakartaSans_700Bold', 800: 'PlusJakartaSans_800ExtraBold' },
  bn: { 400: 'HindSiliguri_400Regular', 600: 'HindSiliguri_600SemiBold', 700: 'HindSiliguri_700Bold', 800: 'HindSiliguri_700Bold' },
} as const;
export type Weight = 400 | 600 | 700 | 800;
