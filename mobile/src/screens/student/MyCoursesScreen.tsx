import React, { useState } from 'react';
import { View } from 'react-native';
import { Me } from '../../api/endpoints';
import type { Analytics, Course } from '../../api/types';
import { useApi } from '../../hooks/useApi';
import { useReloadOnFocus } from '../../hooks/useReloadOnFocus';
import { Button, DataView, FadeIn, Screen, Segmented, StatTile, TabHeader, StateView } from '../../components/ui';
import { CourseRow } from '../../components/CourseCards';
import { useNum, useT } from '../../i18n';
import { useColors } from '../../theme';

export default function MyCoursesScreen({ navigation }: any) {
  const t = useT();
  const n = useNum();
  const c = useColors();
  // Re-fetch every time the tab is focused so progress reflects what was just watched.
  const state = useApi(() => Me.analytics());
  useReloadOnFocus(state.reload);
  const [tab, setTab] = useState<'progress' | 'done'>('progress');
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TabHeader title={t('myCourses')} />
      <Screen onRefresh={state.reload} refreshing={false}>
        <DataView state={state} isEmpty={(d: Analytics) => d.courses.length === 0}
          empty={{ icon: 'book-open', title: t('empty'), body: t('emptyBody'), action: t('explore'), onAction: () => navigation.navigate('Home') }}>
          {(d: Analytics) => {
            const list = d.courses.filter((x: Course) => (tab === 'done' ? !!x.completed : !x.completed));
            return (
              <>
                <FadeIn style={{ flexDirection: 'row', gap: 10, marginBottom: 16 }}>
                  <StatTile icon="book-open" value={n(d.enrolledCourses)} label={t('enrolled')} />
                  <StatTile icon="award" value={n(d.completedCourses)} label={t('completed')} />
                  <StatTile icon="trending-up" value={`${n(Math.round(d.avgProgress))}%`} label={t('avgProgress')} />
                </FadeIn>
                <Segmented value={tab} onChange={setTab} options={[{ value: 'progress', label: t('inProgress') }, { value: 'done', label: t('completed') }]} />
                <View style={{ height: 14 }} />
                {list.length === 0 && <StateView icon={tab === 'done' ? 'award' : 'play-circle'} title={t('empty')} body={t('emptyBody')} />}
                {list.map((x, i) => (
                  <FadeIn key={x.id} index={i}>
                    <CourseRow course={x} progress={Number(x.progress ?? 0)} onPress={() => navigation.navigate('CourseDetail', { id: x.id })} />
                    {x.completed ? <Button title={t('viewCertificate')} icon="award" variant="secondary" small onPress={() => navigation.navigate('Certificate', { courseId: x.id })} style={{ marginTop: -4, marginBottom: 14 }} /> : null}
                  </FadeIn>
                ))}
              </>
            );
          }}
        </DataView>
      </Screen>
    </View>
  );
}
