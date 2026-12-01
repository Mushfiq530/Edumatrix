import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { useAuth } from '../../auth/AuthContext';
import { errorMessage } from '../../api/client';
import { Button, FadeIn, Field, H1, Muted, ProgressBar, Screen, Txt } from '../../components/ui';
import { useT } from '../../i18n';
import { useColors } from '../../theme';

// UTF-8 length, the unit bcrypt's 72 limit is in (Hermes has no Buffer). A Bangla letter is 3 bytes.
const utf8Bytes = (str: string) => {
  let n = 0;
  for (const ch of str) { const c = ch.codePointAt(0) as number; n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4; }
  return n;
};
const strength = (p: string) => {
  let sc = 0;
  if (p.length >= 8) sc++; if (p.length >= 12) sc++; if (/[A-Z]/.test(p) && /[a-z]/.test(p)) sc++; if (/\d/.test(p)) sc++; if (/[^A-Za-z0-9]/.test(p)) sc++;
  return sc;
};

export default function RegisterScreen() {
  const { signUp } = useAuth();
  const t = useT();
  const c = useColors();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const sc = strength(password);

  const submit = async () => {
    if (name.trim().length < 2) return Alert.alert(t('register'), 'Enter your full name.');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return Alert.alert(t('register'), 'Enter a valid email address.');
    // Same rule as the API: 8+ characters, at most 72 BYTES (bcrypt ignores everything past that).
    if (password.length < 8 || utf8Bytes(password) > 72) return Alert.alert(t('register'), t('passwordHint'));
    setBusy(true);
    try { await signUp(name, email, password); }
    catch (e) { Alert.alert(t('register'), errorMessage(e)); }
    finally { setBusy(false); }
  };
  return (
    <Screen>
      <FadeIn>
        <H1>{t('register')}</H1>
        <Muted style={{ marginTop: 6, marginBottom: 22 }}>{t('createAccountHint')}</Muted>
        <Field label={t('name')} icon="user" value={name} onChangeText={setName} autoCapitalize="words" />
        <Field label={t('email')} icon="mail" value={email} onChangeText={setEmail} keyboardType="email-address" />
        <Field label={t('password')} icon="lock" value={password} onChangeText={setPassword} secureTextEntry hint={t('passwordHint')} />
        {password.length > 0 && (
          <View style={{ marginTop: -6, marginBottom: 18 }}>
            <ProgressBar value={(sc / 5) * 100} height={6} />
            <Txt w={700} size={12} color={sc <= 2 ? c.danger : sc <= 3 ? c.warning : c.success} style={{ marginTop: 6 }}>
              {sc <= 2 ? 'Weak' : sc <= 3 ? 'Okay' : 'Strong'}
            </Txt>
          </View>
        )}
        <Button title={t('register')} icon="user-plus" onPress={submit} loading={busy} />
      </FadeIn>
    </Screen>
  );
}
