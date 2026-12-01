import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { Courses, Videos } from '../../api/endpoints';
import { errorMessage } from '../../api/client';
import type { Course } from '../../api/types';
import { useApi } from '../../hooks/useApi';
import { Button, CoverArt, DataView, FadeIn, Field, PressScale, Screen, Txt } from '../../components/ui';
import { useT } from '../../i18n';
import { useColors } from '../../theme';

export default function UploadScreen({ route, navigation }: any) {
  const t = useT();
  const c = useColors();
  const state = useApi(() => Courses.mine());
  const [courseId, setCourseId] = useState<number | null>(route?.params?.courseId ?? null);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [mins, setMins] = useState('10');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!courseId) return Alert.alert(t('chooseCourse'), 'Choose which course this lesson belongs to.');
    if (!title.trim()) return Alert.alert(t('lessonTitle'), 'Give the lesson a title.');
    if (!/^https?:\/\//i.test(url.trim())) return Alert.alert(t('videoUrl'), 'The video link must start with http:// or https://');
    const duration_min = Number(mins);
    if (!Number.isInteger(duration_min) || duration_min < 0 || duration_min > 1440) return Alert.alert(t('duration'), 'Minutes must be 0-1440.');
    setBusy(true);
    try {
      await Videos.add({ course_id: courseId, title: title.trim(), video_url: url.trim(), duration_min });
      Alert.alert('✓', 'Lesson added to the end of the course.', [{ text: 'OK', onPress: () => navigation.goBack() }]);
    } catch (e) { Alert.alert(t('saveLesson'), errorMessage(e)); }
    finally { setBusy(false); }
  };

  return (
    <Screen>
      <DataView state={state} isEmpty={(d: Course[]) => d.length === 0}
        empty={{ icon: 'layers', title: t('empty'), action: t('newCourse'), onAction: () => navigation.replace('CreateCourse') }}>
        {(cs: Course[]) => (
          <FadeIn>
            <Txt w={600} size={13} style={{ marginBottom: 8 }}>{t('chooseCourse')}</Txt>
            {cs.filter((x) => x.status !== 'archived').map((co) => {
              const on = courseId === co.id;
              return (
                <PressScale key={co.id} onPress={() => setCourseId(co.id)}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 16, marginBottom: 8, borderWidth: 1.5,
                    borderColor: on ? (c.dark ? c.accent : c.brand3) : c.line, backgroundColor: on ? c.tabActiveBg : c.raised }}>
                    <CoverArt seed={co.title + (co.category ?? '')} size={40} r={10} />
                    <Txt w={on ? 700 : 600} size={14} lines={1} style={{ flex: 1 }}>{co.title}</Txt>
                    <Feather name={on ? 'check-circle' : 'circle'} size={20} color={on ? (c.dark ? c.accent : c.brand1) : c.muted} />
                  </View>
                </PressScale>
              );
            })}
            <View style={{ height: 12 }} />
            <Field label={t('lessonTitle')} icon="type" value={title} onChangeText={setTitle} autoCapitalize="sentences" />
            <Field label={t('videoUrl')} icon="youtube" value={url} onChangeText={setUrl} keyboardType="url" placeholder="https://youtu.be/..." />
            <Field label={t('duration')} icon="clock" value={mins} onChangeText={setMins} keyboardType="number-pad" />
            <Button title={t('saveLesson')} icon="upload-cloud" onPress={submit} loading={busy} />
          </FadeIn>
        )}
      </DataView>
    </Screen>
  );
}
