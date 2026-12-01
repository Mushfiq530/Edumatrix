import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../auth/AuthContext';
import { errorMessage } from '../../api/client';
import { Button, Chip, Eyebrow, FadeIn, Field, Hero, Icon, Logo, Muted, Txt } from '../../components/ui';
import { setLang, useLang, useT } from '../../i18n';
import { getApiBaseUrl } from '../../config';
import { useColors } from '../../theme';
import { useFocusEffect } from '@react-navigation/native';

// Seeded demo users (database/seed.sql) - handy when showing the prototype.
const DEMO = [
  { role: 'student' as const, email: 'rahul.verma@email.com', password: 'Password@123' },
  { role: 'teacher' as const, email: 'aarav.sharma@email.com', password: 'Password@123' },
  { role: 'admin' as const, email: 'admin@edumatrix.com', password: 'Admin@12345' },
];

export default function LoginScreen({ navigation }: any) {
  const { signIn } = useAuth();
  const t = useT();
  const c = useColors();
  const lang = useLang();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [server, setServer] = useState(getApiBaseUrl());
  useFocusEffect(React.useCallback(() => setServer(getApiBaseUrl()), []));

  const submit = async () => {
    if (!email || !password) return Alert.alert(t('signIn'), `${t('email')} / ${t('password')}`);
    setBusy(true);
    try { await signIn(email, password); }
    catch (e) { Alert.alert(t('signIn'), errorMessage(e)); }
    finally { setBusy(false); }
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Hero style={{ borderRadius: 0, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, paddingTop: insets.top + 18, paddingBottom: 34, marginBottom: 0 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Logo onDark size={20} />
            <Pressable onPress={() => setLang(lang === 'en' ? 'bn' : 'en')} hitSlop={8}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(200,236,88,0.42)' }}>
              <Icon name="globe" size={14} color="#eaf6d6" />
              <Txt w={700} size={12} color="#eaf6d6">{lang === 'en' ? 'বাংলা' : 'English'}</Txt>
            </Pressable>
          </View>
          <View style={{ marginTop: 34 }}>
            <Eyebrow color={c.accent}>{t('tagline')}</Eyebrow>
            <Txt w={800} size={30} color={c.heroText} style={{ marginTop: 8 }}>{t('welcomeBack')}</Txt>
            <Txt size={15} color={c.heroMuted} style={{ marginTop: 6 }}>{t('signInToContinue')}</Txt>
          </View>
        </Hero>

        <FadeIn style={{ padding: 20 }}>
          <Field label={t('email')} icon="mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" placeholder="you@email.com" />
          <Field label={t('password')} icon="lock" value={password} onChangeText={setPassword} secureTextEntry placeholder="••••••••" />
          <Pressable onPress={() => navigation.navigate('ForgotPassword')} style={{ alignSelf: 'flex-end', marginTop: -6, marginBottom: 16 }} hitSlop={8}>
            <Txt w={700} size={13} color={c.dark ? c.accent : c.brand3}>{t('forgotPassword')}</Txt>
          </Pressable>
          <Button title={t('signIn')} icon="log-in" onPress={submit} loading={busy} />

          <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 18, gap: 6 }}>
            <Muted>{t('noAccount')}</Muted>
            <Pressable onPress={() => navigation.navigate('Register')} hitSlop={8}><Txt w={700} size={14} color={c.dark ? c.accent : c.brand3}>{t('register')}</Txt></Pressable>
          </View>

          <View style={{ marginTop: 26 }}>
            <Eyebrow>{t('demoAccounts')}</Eyebrow>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              {DEMO.map((d) => (
                <Chip key={d.role} label={t(d.role)} icon={d.role === 'admin' ? 'shield' : d.role === 'teacher' ? 'briefcase' : 'user'}
                  active={email === d.email} onPress={() => { setEmail(d.email); setPassword(d.password); }} />
              ))}
            </View>
          </View>

          <Pressable onPress={() => navigation.navigate('Server')}
            style={{ marginTop: 22, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: c.line }}>
            <Icon name="server" size={16} color={c.muted} />
            <View style={{ flex: 1 }}>
              <Muted size={11}>{t('server')}</Muted>
              <Txt w={600} size={13} lines={1}>{server}</Txt>
            </View>
            <Icon name="edit-2" size={15} color={c.muted} />
          </Pressable>
        </FadeIn>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
