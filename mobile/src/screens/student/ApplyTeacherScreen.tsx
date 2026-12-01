import React, { useState } from 'react';
import { Alert } from 'react-native';
import { TeacherApplications } from '../../api/endpoints';
import { errorMessage } from '../../api/client';
import { Button, Eyebrow, FadeIn, Field, Hero, Screen, Txt } from '../../components/ui';
import { useT } from '../../i18n';
import { useColors } from '../../theme';

export default function ApplyTeacherScreen({ navigation }: any) {
  const t = useT();
  const c = useColors();
  const [qualification, setQ] = useState('');
  const [area, setA] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!qualification.trim() || !area.trim()) return Alert.alert(t('applyTeach'), `${t('qualification')} / ${t('expertise')}`);
    setBusy(true);
    try { await TeacherApplications.submit(qualification.trim(), area.trim()); Alert.alert('✓', 'An admin will review your application.'); navigation.goBack(); }
    catch (e) { Alert.alert(t('applyTeach'), errorMessage(e)); }
    finally { setBusy(false); }
  };
  return (
    <Screen>
      <FadeIn>
        <Hero>
          <Eyebrow color={c.accent}>{t('teacher')}</Eyebrow>
          <Txt w={800} size={22} color={c.heroText} style={{ marginTop: 8, maxWidth: '85%' }}>{t('applyTeachBody')}</Txt>
        </Hero>
        <Field label={t('qualification')} icon="award" value={qualification} onChangeText={setQ} autoCapitalize="sentences" multiline placeholder="e.g. MSc in Physics, 5 years teaching" />
        <Field label={t('expertise')} icon="target" value={area} onChangeText={setA} autoCapitalize="sentences" placeholder="e.g. HSC Physics" />
        <Button title={t('submit')} icon="send" onPress={submit} loading={busy} />
      </FadeIn>
    </Screen>
  );
}
