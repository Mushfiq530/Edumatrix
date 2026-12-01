import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { Reports } from '../../api/endpoints';
import { errorMessage } from '../../api/client';
import { Button, Chip, FadeIn, Field, Muted, Screen, Txt } from '../../components/ui';
import { useT } from '../../i18n';

const CATEGORIES = ['Technical', 'Content', 'Payment', 'Account', 'Other'];

/** Same endpoint as the web app's "Report a problem" (POST /api/reports). */
export default function ReportScreen({ navigation }: any) {
  const t = useT();
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('Technical');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!subject.trim() || !description.trim()) return Alert.alert(t('reportProblem'), `${t('subject')} / ${t('description')}`);
    setBusy(true);
    try { await Reports.submit({ subject: subject.trim(), description: description.trim(), category }); Alert.alert('✓', t('reportSent')); navigation.goBack(); }
    catch (e) { Alert.alert(t('reportProblem'), errorMessage(e)); }
    finally { setBusy(false); }
  };
  return (
    <Screen>
      <FadeIn>
        <Muted style={{ marginBottom: 16 }}>An admin reviews every report.</Muted>
        <Txt w={600} size={13} style={{ marginBottom: 8 }}>{t('category')}</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
          {CATEGORIES.map((x) => <Chip key={x} label={x} active={category === x} onPress={() => setCategory(x)} />)}
        </View>
        <Field label={t('subject')} icon="type" value={subject} onChangeText={setSubject} autoCapitalize="sentences" />
        <Field label={t('description')} icon="align-left" value={description} onChangeText={setDescription} autoCapitalize="sentences" multiline />
        <Button title={t('sendReport')} icon="send" onPress={submit} loading={busy} />
      </FadeIn>
    </Screen>
  );
}
