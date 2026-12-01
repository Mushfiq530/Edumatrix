import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Field, Muted, Pill, Screen, Txt } from '../../components/ui';
import { getApiBaseUrl, normaliseServerUrl, setApiBaseUrl } from '../../config';
import { pingServer } from '../../api/client';
import { useT } from '../../i18n';

/** Lets the person point the app at their PC without rebuilding the APK. */
export function ServerForm({ onSaved }: { onSaved?: () => void }) {
  const t = useT();
  const [value, setValue] = useState(getApiBaseUrl().replace(/^https?:\/\//, '').replace(/\/api$/, ''));
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<'ok' | 'fail' | 'bad' | null>(null);
  const url = normaliseServerUrl(value);
  const save = async () => {
    if (!url) return setStatus('bad');
    setBusy(true); setStatus(null);
    const ok = await pingServer(url);
    setBusy(false);
    setStatus(ok ? 'ok' : 'fail');
    if (ok) { await setApiBaseUrl(url); onSaved?.(); }
  };
  return (
    <View>
      <Field label={t('serverAddress')} icon="server" value={value} onChangeText={(v) => { setValue(v); setStatus(null); }}
        placeholder="192.168.0.105" keyboardType="url" autoCorrect={false} hint={t('serverHint')} />
      {url && <Muted size={12} style={{ marginTop: -6, marginBottom: 12 }}>→ {url}</Muted>}
      {status === 'ok' && <View style={{ marginBottom: 12 }}><Pill tone="success" icon="check" label={t('serverOk')} /></View>}
      {(status === 'fail' || status === 'bad') && <View style={{ marginBottom: 12 }}><Pill tone="danger" icon="alert-triangle" label={t('serverFail')} /></View>}
      <Button title={t('testConnection')} icon="zap" onPress={save} loading={busy} />
    </View>
  );
}

export default function ServerScreen({ navigation }: any) {
  return (
    <Screen>
      <Card>
        <Txt w={700} size={16} style={{ marginBottom: 6 }}>Wi-Fi demo setup</Txt>
        <Muted>1. Run start.bat on the PC.  2. Phone and PC on the same Wi-Fi.  3. Type the PC's IPv4 below.</Muted>
      </Card>
      <ServerForm onSaved={() => setTimeout(() => navigation.goBack(), 600)} />
    </Screen>
  );
}
