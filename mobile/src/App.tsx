import React, { useEffect, useState } from 'react';
import { StatusBar, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './auth/AuthContext';
import RootNavigator from './navigation/RootNavigator';
import { loadPrefs } from './prefs/prefs';
import { initLang } from './i18n';
import { ThemeProvider, useColors } from './theme';
import IntroAnimation from './components/IntroAnimation';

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
  // The EduMatrix opening animation plays on top every time the app starts, while prefs load.
  const [intro, setIntro] = useState(true);
  useEffect(() => { loadPrefs().finally(() => { initLang(); setReady(true); }); }, []);
  return (
    <View style={{ flex: 1, backgroundColor: '#EEF3EE' }}>
      {ready && (
        <SafeAreaProvider>
          <ThemeProvider><Themed /></ThemeProvider>
        </SafeAreaProvider>
      )}
      {intro && <IntroAnimation ready={ready} onDone={() => setIntro(false)} />}
    </View>
  );
}
