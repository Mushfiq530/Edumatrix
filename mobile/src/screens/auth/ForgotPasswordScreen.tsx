import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { Auth } from '../../api/endpoints';
import { errorMessage } from '../../api/client';
import { Button, FadeIn, Field, H1, Muted, Screen } from '../../components/ui';
import { useT } from '../../i18n';
import { useColors } from '../../theme';

export default function ForgotPasswordScreen({ navigation }: any) {
  const t = useT();
  const c = useColors();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return Alert.alert(t('forgotPassword'), 'Enter the e-mail address of your account.');
    setBusy(true);
    try {
      await Auth.forgotPassword(email.trim());
      // Same message whether or not the address has an account (the server does not say).
      Alert.alert('Check your inbox', 'If that e-mail is registered, a reset link has been sent. Open it, choose a new password, then sign in here.');
      navigation.goBack();
    } catch (e) { Alert.alert(t('forgotPassword'), errorMessage(e)); }
    finally { setBusy(false); }
  };
  return (
    <Screen>
      <FadeIn>
        <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: c.tabActiveBg, alignItems: 'center', justifyContent: 'center', marginBottom: 18 }}>
          <Feather name="key" size={28} color={c.dark ? c.accent : c.brand1} />
        </View>
        <H1>{t('forgotPassword')}</H1>
        <Muted style={{ marginTop: 6, marginBottom: 22 }}>We will e-mail you a link that is valid for 30 minutes.</Muted>
        <Field label={t('email')} icon="mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" />
        <Button title="Send reset link" icon="send" onPress={submit} loading={busy} />
      </FadeIn>
    </Screen>
  );
}
