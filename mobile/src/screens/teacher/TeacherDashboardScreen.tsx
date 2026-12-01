import React from 'react';
import { View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { Courses, Live } from '../../api/endpoints';
import type { Course } from '../../api/types';
import { useApi } from '../../hooks/useApi';
import { useReloadOnFocus } from '../../hooks/useReloadOnFocus';
import { useUnread } from '../../hooks/useUnread';
import { useAuth } from '../../auth/AuthContext';
import { DataView, Eyebrow, FadeIn, Hero, IconButton, PressScale, Screen, SectionHeader, SkeletonCards, StatTile, TabHeader, Txt, Pill } from '../../components/ui';
import { CourseRow } from '../../components/CourseCards';
import { useNum, useT } from '../../i18n';
import { useColors } from '../../theme';
import { greetingKey } from '../../utils/format';
import { fmtDhaka } from '../../utils/time';

export default function TeacherDashboardScreen({ navigation }: any) {
  const { user } = useAuth();
  const t = useT();
  const n = useNum();
  const c = useColors();
  const unread = useUnread();
  const state = useApi(() => Courses.mine());
  const live = useApi(() => Live.mine('upcoming'));
  useReloadOnFocus(state.reload);
  useReloadOnFocus(live.reload);
  const nextLive = (live.data ?? []).find((l) => l.status === 'scheduled' || l.status === 'live');
  const actions = [
    { icon: 'plus-square', label: t('newCourse'), go: () => navigation.navigate('CreateCourse') },
    { icon: 'upload-cloud', label: t('addLesson'), go: () => navigation.navigate('Upload') },
    { icon: 'video', label: t('scheduleLive'), go: () => navigation.navigate('ScheduleLive') },
  ];
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TabHeader subtitle={`${t(greetingKey())},`} title={(user?.name ?? '').split(' ')[0]}
        right={<IconButton name="bell" badge={unread} onPress={() => navigation.navigate('Notifications')} />} />
      <Screen onRefresh={() => { state.reload(); live.reload(); }} refreshing={false}>
        <DataView state={state} skeleton={<SkeletonCards hero count={2} />}>
          {(cs: Course[]) => (
            <>
              <FadeIn>
                <Hero>
                  <Eyebrow color={c.accent}>{t('dashboard')}</Eyebrow>
                  <Txt w={800} size={22} color={c.heroText} style={{ marginTop: 8 }}>{t('keepGoing')}</Txt>
                  {nextLive ? (
                    <PressScale onPress={() => navigation.navigate('Live')} style={{ marginTop: 16 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: 'rgba(200,236,88,0.12)', borderWidth: 1, borderColor: 'rgba(200,236,88,0.35)' }}>
                        <Feather name="radio" size={18} color={c.accent} />
                        <View style={{ flex: 1 }}>
                          <Txt w={700} size={14} color={c.heroText} lines={1}>{nextLive.title}</Txt>
                          <Txt size={12} color={c.heroMuted}>{fmtDhaka(nextLive.starts_at)}</Txt>
                        </View>
                        {nextLive.status === 'live' ? <Pill tone="danger" label={t('liveNow')} /> : <Feather name="chevron-right" size={18} color={c.heroMuted} />}
                      </View>
                    </PressScale>
                  ) : null}
                </Hero>
              </FadeIn>
              <FadeIn index={1} style={{ flexDirection: 'row', gap: 10 }}>
                <StatTile icon="layers" value={n(cs.length)} label={t('yourCourses')} />
                <StatTile icon="globe" value={n(cs.filter((x) => x.status === 'published').length)} label={t('published')} />
                <StatTile icon="edit-3" value={n(cs.filter((x) => x.status !== 'published').length)} label={t('drafts')} />
              </FadeIn>
              <SectionHeader title={t('quickActions')} />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {actions.map((a, i) => (
                  <FadeIn key={a.label} index={i + 2} style={{ flex: 1 }}>
                    <PressScale onPress={a.go}>
                      <View style={{ alignItems: 'center', padding: 14, borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.raised, minHeight: 104 }}>
                        <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: c.tabActiveBg, alignItems: 'center', justifyContent: 'center' }}>
                          <Feather name={a.icon} size={20} color={c.dark ? c.accent : c.brand1} />
                        </View>
                        <Txt w={700} size={12} center style={{ marginTop: 8 }}>{a.label}</Txt>
                      </View>
                    </PressScale>
                  </FadeIn>
                ))}
              </View>
              {cs.length > 0 && (
                <>
                  <SectionHeader title={t('yourCourses')} action={t('all')} onAction={() => navigation.navigate('TeacherCourses')} />
                  {cs.slice(0, 4).map((x, i) => <FadeIn key={x.id} index={i}><CourseRow course={x} onPress={() => navigation.navigate('CourseDetail', { id: x.id })} /></FadeIn>)}
                </>
              )}
            </>
          )}
        </DataView>
      </Screen>
    </View>
  );
}
