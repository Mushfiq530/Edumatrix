import React, { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { Courses, Live } from '../../api/endpoints';
import { errorMessage } from '../../api/client';
import type { Course } from '../../api/types';
import { useApi } from '../../hooks/useApi';
import { Button, Chip, FadeIn, Field, Muted, Screen, Skeleton, Txt } from '../../components/ui';
import { useT } from '../../i18n';
import { dhakaDate, dhakaToIso } from '../../utils/time';

export default function ScheduleLiveClassScreen({ navigation, route }: any) {
  const t = useT();
  const courses = useApi(() => Courses.mine());
  const [courseId, setCourseId] = useState<number | null>(route?.params?.courseId ?? null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(dhakaDate(1));
  const [time, setTime] = useState('20:00');
  const [duration, setDuration] = useState('60');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const iso = dhakaToIso(date.trim(), time.trim());
    const mins = Number(duration);
    if (!courseId) return Alert.alert(t('chooseCourse'), 'Pick the course this class belongs to.');
    if (title.trim().length < 3) return Alert.alert(t('title'), 'Give the class a title (3+ characters).');
    if (!iso) return Alert.alert('Date / time', 'Use the format 2026-10-12 and 20:00 (Bangladesh time).');
    if (!Number.isInteger(mins) || mins < 5 || mins > 480) return Alert.alert(t('duration'), 'Between 5 and 480 minutes.');
    setBusy(true);
    try {
      await Live.schedule({
        course_id: courseId, title: title.trim(), starts_at: iso, duration_min: mins,
        ...(description.trim() ? { description: description.trim() } : {}),
        ...(link.trim() ? { join_url: link.trim() } : {}), // empty = the server creates a private Jitsi room
      });
      Alert.alert('✓', 'Scheduled. Enrolled students have been notified.');
      navigation.goBack();
    } catch (e) { Alert.alert(t('schedule'), errorMessage(e)); }
    finally { setBusy(false); }
  };

  const list = (courses.data ?? []).filter((x: Course) => x.status !== 'archived');
  return (
    <Screen>
      <FadeIn>
        <Txt w={600} size={13} style={{ marginBottom: 8 }}>{t('chooseCourse')}</Txt>
        {courses.loading && !courses.data ? <Skeleton height={36} r={18} /> : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginBottom: 18 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
            {list.map((x) => <Chip key={x.id} label={x.title} active={courseId === x.id} onPress={() => setCourseId(x.id)} />)}
          </ScrollView>
        )}
        {courses.error && <Muted>{courses.error}</Muted>}
        <Field label={t('title')} icon="type" value={title} onChangeText={setTitle} autoCapitalize="sentences" />
        <Field label={`${t('description')} (optional)`} icon="align-left" value={description} onChangeText={setDescription} autoCapitalize="sentences" multiline />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1.4 }}><Field label="Date (YYYY-MM-DD)" icon="calendar" value={date} onChangeText={setDate} keyboardType="numbers-and-punctuation" /></View>
          <View style={{ flex: 1 }}><Field label="Time (24h)" icon="clock" value={time} onChangeText={setTime} keyboardType="numbers-and-punctuation" /></View>
        </View>
        <Muted size={12} style={{ marginTop: -8, marginBottom: 14 }}>Bangladesh time (UTC+6)</Muted>
        <Field label={t('duration')} icon="watch" value={duration} onChangeText={setDuration} keyboardType="number-pad" />
        <Field label="Meeting link (optional)" icon="link" value={link} onChangeText={setLink} keyboardType="url"
          hint="Google Meet, Zoom, Teams, Jitsi or Whereby. Leave empty and a private Jitsi room is created for you." />
        <Button title={t('schedule')} icon="calendar" onPress={submit} loading={busy} />
      </FadeIn>
    </Screen>
  );
}
