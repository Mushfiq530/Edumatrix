import React, { useEffect, useState } from 'react';
import { StatusBar, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './auth/AuthContext';
import RootNavigator from './navigation/RootNavigator';
import { loadPrefs } from './prefs/prefs';
import { initLang } from './i18n';
import { ThemeProvider, useColors } from './theme';

function Themed() {
  const c = useColors();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar barStyle={c.dark ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />
      <AuthProvider><RootNavigator /></AuthProvider>
    </View>
  );
}

export default function App() {
  // Server address, language and theme must be known before the first request / first paint.
  const [ready, setReady] = useState(false);
  useEffect(() => { loadPrefs().finally(() => { initLang(); setReady(true); }); }, []);
  if (!ready) return <View style={{ flex: 1, backgroundColor: '#12333c' }} />;
  return (
    <SafeAreaProvider>
      <ThemeProvider><Themed /></ThemeProvider>
    </SafeAreaProvider>
  );
}
