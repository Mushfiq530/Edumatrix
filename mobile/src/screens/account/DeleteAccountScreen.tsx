import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { Button, FadeIn, Field, Muted, Screen, Txt } from '../../components/ui';
import { useT } from '../../i18n';
import { useColors } from '../../theme';

export default function DeleteAccountScreen() {
  const t = useT();
  const c = useColors();
  const { user, deleteAccount } = useAuth();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try { await deleteAccount(password); } // on success the session ends and the app returns to the sign-in screen
    catch (e) { setBusy(false); Alert.alert(t('deleteAccount'), errorMessage(e)); }
  };
  const confirm = () => {
    if (!password) return Alert.alert(t('deleteAccount'), 'Enter your password to confirm.');
    Alert.alert(`${t('deleteAccount')}?`, 'This cannot be undone.', [
      { text: t('cancel'), style: 'cancel' },
      { text: t('delete'), style: 'destructive', onPress: run },
    ]);
  };
  return (
    <Screen>
      <FadeIn>
        <View style={{ padding: 16, borderRadius: 20, backgroundColor: c.dangerBg, marginBottom: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <Feather name="alert-triangle" size={18} color={c.danger} />
            <Txt w={700} size={15} color={c.danger}>What happens</Txt>
          </View>
          <Txt size={14}>Your name, e-mail, enrolments, progress, certificates, reviews and notifications are erased. Purchase records are kept without your identity.</Txt>
          {user?.role === 'teacher' && (
            <Muted style={{ marginTop: 8 }}>As a teacher: your courses are withdrawn (your students keep their records), upcoming live classes are cancelled and students are told. Withdraw any wallet balance first.</Muted>
          )}
        </View>
        <Field label={t('password')} icon="lock" value={password} onChangeText={setPassword} secureTextEntry />
        <Button title={t('deleteAccount')} icon="trash-2" variant="danger" onPress={confirm} loading={busy} />
      </FadeIn>
    </Screen>
  );
}
