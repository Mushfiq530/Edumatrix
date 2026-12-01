import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { Categories, Courses } from '../../api/endpoints';
import { useApi } from '../../hooks/useApi';
import { errorMessage } from '../../api/client';
import { Button, Chip, FadeIn, Field, Muted, Screen, Segmented, Txt } from '../../components/ui';
import { useT } from '../../i18n';
import { useColors } from '../../theme';

const LEVELS = ['beginner', 'intermediate', 'advanced'] as const; // DB enum is lowercase

export default function CreateCourseScreen({ navigation }: any) {
  const t = useT();
  const c = useColors();
  const [f, setF] = useState({ title: '', description: '', price: '0', category_id: '', difficulty: 'beginner' as (typeof LEVELS)[number] });
  const cats = useApi(() => Categories.list());
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }));

  const submit = async () => {
    const price = Number(f.price), category_id = Number(f.category_id);
    if (f.title.trim().length < 3) return Alert.alert(t('title'), 'Use at least 3 characters.');
    if (!f.description.trim()) return Alert.alert(t('description'), 'Describe what students will learn.');
    if (!Number.isFinite(price) || price < 0) return Alert.alert(t('price'), 'Price must be 0 or more.');
    if (!Number.isInteger(category_id) || category_id < 1) return Alert.alert(t('category'), 'Choose a category for this course.');
    setBusy(true);
    try {
      // instructor_id is never sent: the API takes it from the token (bug #3 / #15).
      await Courses.create({ title: f.title.trim(), description: f.description.trim(), price, category_id, difficulty: f.difficulty });
      Alert.alert('✓', 'Saved as a draft. Add lessons, then publish it.');
      navigation.goBack();
    } catch (e) { Alert.alert(t('createCourse'), errorMessage(e)); }
    finally { setBusy(false); }
  };
  return (
    <Screen>
      <FadeIn>
        <Field label={t('title')} icon="type" value={f.title} onChangeText={set('title')} autoCapitalize="words" />
        <Field label={t('description')} icon="align-left" value={f.description} onChangeText={set('description')} autoCapitalize="sentences" multiline />
        <Field label={t('price')} icon="tag" value={f.price} onChangeText={set('price')} keyboardType="numeric" />
        <Txt w={600} size={13} style={{ marginBottom: 8 }}>{t('category')}</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
          {(cats.data ?? []).map((x) => <Chip key={x.id} label={x.name} active={f.category_id === String(x.id)} onPress={() => set('category_id')(String(x.id))} />)}
          {cats.error && <Muted style={{ color: c.danger }}>{cats.error}</Muted>}
        </View>
        <Txt w={600} size={13} style={{ marginBottom: 8 }}>{t('difficulty')}</Txt>
        <Segmented value={f.difficulty} onChange={(v) => setF((p) => ({ ...p, difficulty: v }))} options={LEVELS.map((l) => ({ value: l, label: t(l) }))} />
        <Button title={t('createCourse')} icon="check" onPress={submit} loading={busy} style={{ marginTop: 22 }} />
      </FadeIn>
    </Screen>
  );
}
