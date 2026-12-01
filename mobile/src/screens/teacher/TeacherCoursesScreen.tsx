import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { Courses } from '../../api/endpoints';
import { errorMessage } from '../../api/client';
import type { Course } from '../../api/types';
import { useApi } from '../../hooks/useApi';
import { useReloadOnFocus } from '../../hooks/useReloadOnFocus';
import { Button, CoverArt, DataView, FadeIn, IconButton, Pill, PressScale, Screen, Segmented, TabHeader, Txt } from '../../components/ui';
import { useT } from '../../i18n';
import { useColors } from '../../theme';
import { priceLabel } from '../../utils/format';

type F = 'all' | 'published' | 'draft';
export default function TeacherCoursesScreen({ navigation }: any) {
  const t = useT();
  const c = useColors();
  const state = useApi(() => Courses.mine());
  useReloadOnFocus(state.reload);
  const [f, setF] = useState<F>('all');
  const [busy, setBusy] = useState<number | null>(null);

  const setStatus = async (co: Course, status: 'published' | 'draft') => {
    setBusy(co.id);
    try { await Courses.update(co.id, { status }); state.reload(); }
    catch (e) { Alert.alert(t('publish'), errorMessage(e)); }
    finally { setBusy(null); }
  };
  const remove = (co: Course) => Alert.alert(`${t('delete')}?`, `"${co.title}" and its lessons will be removed for everyone.`, [
    { text: t('cancel'), style: 'cancel' },
    { text: t('delete'), style: 'destructive', onPress: async () => {
        try { await Courses.remove(co.id); state.reload(); } catch (e) { Alert.alert(t('delete'), errorMessage(e)); }
      } },
  ]);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TabHeader title={t('courses')} right={<IconButton name="plus" onPress={() => navigation.navigate('CreateCourse')} />} />
      <Screen onRefresh={state.reload} refreshing={false}>
        <Segmented value={f} onChange={setF} options={[{ value: 'all', label: t('all') }, { value: 'published', label: t('published') }, { value: 'draft', label: t('drafts') }]} />
        <View style={{ height: 14 }} />
        <DataView state={state} isEmpty={(d: Course[]) => d.length === 0}
          empty={{ icon: 'layers', title: t('empty'), body: t('emptyBody'), action: t('newCourse'), onAction: () => navigation.navigate('CreateCourse') }}>
          {(cs: Course[]) => cs.filter((x) => f === 'all' || (f === 'published' ? x.status === 'published' : x.status !== 'published')).map((co, i) => {
            const pub = co.status === 'published';
            return (
              <FadeIn key={co.id} index={i}>
                <View style={{ borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.raised, padding: 12, marginBottom: 12 }}>
                  <PressScale onPress={() => navigation.navigate('CourseDetail', { id: co.id })}>
                    <View style={{ flexDirection: 'row', gap: 12 }}>
                      <CoverArt seed={co.title + (co.category ?? '')} size={64} r={14} />
                      <View style={{ flex: 1 }}>
                        <Txt w={700} size={15} lines={2}>{co.title}</Txt>
                        <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                          <Pill tone={pub ? 'success' : co.status === 'archived' ? 'neutral' : 'warning'} label={pub ? t('published') : co.status === 'archived' ? t('archived') : t('draft')} />
                          <Pill label={priceLabel(co)} />
                        </View>
                      </View>
                    </View>
                  </PressScale>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                    <Button small variant={pub ? 'ghost' : 'secondary'} icon={pub ? 'eye-off' : 'globe'} title={pub ? t('unpublish') : t('publish')}
                      loading={busy === co.id} onPress={() => setStatus(co, pub ? 'draft' : 'published')} style={{ flex: 1 }} />
                    <Button small variant="soft" icon="upload-cloud" title={t('lesson')} onPress={() => navigation.navigate('Upload', { courseId: co.id })} style={{ flex: 1 }} />
                    <Button small variant="danger" icon="trash-2" title="" onPress={() => remove(co)} />
                  </View>
                </View>
              </FadeIn>
            );
          })}
        </DataView>
      </Screen>
    </View>
  );
}
