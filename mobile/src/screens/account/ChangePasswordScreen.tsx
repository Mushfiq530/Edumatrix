import React, { useState } from 'react';
import { Alert } from 'react-native';
import { Account } from '../../api/endpoints';
import { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { Button, FadeIn, Field, Muted, Screen } from '../../components/ui';
import { useT } from '../../i18n';

export default function ChangePasswordScreen({ navigation }: any) {
  const t = useT();
  const { applySession } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!current) return Alert.alert(t('changePassword'), 'Enter your current password.');
    if (next.length < 8) return Alert.alert(t('changePassword'), 'Use at least 8 characters.');
    if (next !== again) return Alert.alert(t('changePassword'), 'The new passwords do not match.');
    setBusy(true);
    try {
      const r = await Account.changePassword(current, next);
      await applySession(r); // this device stays signed in; every other device is signed out
      Alert.alert('✓', 'Your password was changed.');
      navigation.goBack();
    } catch (e) { Alert.alert(t('changePassword'), errorMessage(e)); }
    finally { setBusy(false); }
  };
  return (
    <Screen>
      <FadeIn>
        <Muted style={{ marginBottom: 18 }}>Other devices will be signed out.</Muted>
        <Field label="Current password" icon="lock" value={current} onChangeText={setCurrent} secureTextEntry />
        <Field label="New password" icon="key" value={next} onChangeText={setNext} secureTextEntry hint={t('passwordHint')} />
        <Field label="Repeat new password" icon="key" value={again} onChangeText={setAgain} secureTextEntry />
        <Button title={t('changePassword')} icon="check" onPress={submit} loading={busy} />
      </FadeIn>
    </Screen>
  );
}
