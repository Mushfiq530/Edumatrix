import React, { useRef, useState } from 'react';
import { Alert, Animated, Pressable, StyleSheet, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Courses, Enrollments, Live } from '../../api/endpoints';
import { errorMessage, statusOf } from '../../api/client';
import type { Course, LiveClass, Video } from '../../api/types';
import { useApi } from '../../hooks/useApi';
import { useReloadOnFocus } from '../../hooks/useReloadOnFocus';
import { Button, DataView, FadeIn, Hero, Muted, Pill, ProgressBar, SectionHeader, Skeleton, Txt } from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { useT } from '../../i18n';
import { useColors } from '../../theme';
import { isFree, levelLabel, priceLabel, ratingOf } from '../../utils/format';
import { fmtDhaka } from '../../utils/time';

const pctOf = (p?: number | string | null) => Math.max(0, Math.min(100, Number(p) || 0));

export default function CourseDetailScreen({ route, navigation }: any) {
  const { user } = useAuth();
  const t = useT();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const id = route.params.id as number;
  const state = useApi(() => Courses.get(id), [id]);
  const live = useApi(() => Live.forCourse(id).catch(() => [] as LiveClass[]), [id]);
  useReloadOnFocus(state.reload);
  const [busy, setBusy] = useState(false);
  const y = useRef(new Animated.Value(0)).current;

  const enroll = async (co: Course) => {
    setBusy(true);
    try { await Enrollments.enroll(co.id); state.reload(); }
    catch (e) {
      // 402 = paid course; payments arrive in Phase 5 (see context file, known gap 1).
      if (statusOf(e) === 402) Alert.alert(t('enrollFor'), t('paidSoon'));
      else if (statusOf(e) === 409) state.reload();
      else Alert.alert(t('enrollFor'), errorMessage(e));
    } finally { setBusy(false); }
  };
  const play = (co: Course, v: Video) => navigation.navigate('VideoPlayer', { video: v, track: !!co.is_enrolled, courseTitle: co.title });

  const headerBg = y.interpolate({ inputRange: [120, 200], outputRange: [0, 1], extrapolate: 'clamp' });
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Animated.View pointerEvents="none" style={[s.topBar, { height: insets.top + 56, backgroundColor: c.bg, opacity: headerBg, borderBottomColor: c.line }]} />
      <Pressable onPress={() => navigation.goBack()} style={[s.back, { top: insets.top + 8, backgroundColor: 'rgba(18,51,60,0.55)' }]} hitSlop={8}>
        <Feather name="arrow-left" size={20} color="#f3fbe4" />
      </Pressable>
      <DataView state={state} skeleton={<View style={{ padding: 16, paddingTop: insets.top + 70, gap: 12 }}><Skeleton height={200} r={28} /><Skeleton width="70%" height={22} /><Skeleton height={60} /></View>}>
        {(co: Course) => {
          const videos = co.videos ?? [];
          const progress = pctOf(co.progress);
          const next = videos.find((v) => pctOf(v.watched_progress) < 95) ?? videos[0];
          const r = ratingOf(co);
          const canEnroll = user?.role === 'student' && !co.is_enrolled;
          return (
            <>
              <Animated.ScrollView onScroll={Animated.event([{ nativeEvent: { contentOffset: { y } } }], { useNativeDriver: true })} scrollEventThrottle={16}
                contentContainerStyle={{ paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
                <Hero style={{ borderRadius: 0, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, paddingTop: insets.top + 64, paddingBottom: 28 }}>
                  <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                    {co.category ? <Pill tone="accent" label={co.category} /> : null}
                    {co.difficulty ? <Pill label={levelLabel(co.difficulty)} /> : null}
                    {co.completed ? <Pill tone="success" icon="check" label={t('completed')} /> : co.is_enrolled ? <Pill tone="info" label={t('enrolled')} /> : null}
                  </View>
                  <Txt w={800} size={26} color={c.heroText} style={{ marginTop: 12 }}>{co.title}</Txt>
                  <View style={{ flexDirection: 'row', gap: 16, marginTop: 14, flexWrap: 'wrap' }}>
                    <Meta icon="user" text={co.instructor_name ?? ''} />
                    <Meta icon="play-circle" text={`${videos.length} ${t('lessons').toLowerCase()}`} />
                    {r && <Meta icon="star" text={r} />}
                  </View>
                  {co.is_enrolled ? (
                    <View style={{ marginTop: 18 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                        <Txt w={600} size={13} color={c.heroMuted}>{t('progress')}</Txt>
                        <Txt w={800} size={13} color={c.heroText}>{Math.round(progress)}%</Txt>
                      </View>
                      <ProgressBar value={progress} />
                    </View>
                  ) : null}
                </Hero>

                <View style={{ padding: 16 }}>
                  <FadeIn>
                    <SectionHeader title={t('aboutCourse')} />
                    <Txt size={15} style={{ lineHeight: 23 }}>{co.description || '—'}</Txt>
                  </FadeIn>

                  {(live.data ?? []).filter((l) => l.status === 'scheduled' || l.status === 'live').length > 0 && (
                    <FadeIn index={1}>
                      <SectionHeader title={t('liveClasses')} />
                      {(live.data ?? []).filter((l) => l.status === 'scheduled' || l.status === 'live').slice(0, 3).map((l) => (
                        <View key={l.id} style={[s.liveRow, { backgroundColor: c.raised, borderColor: c.line }]}>
                          <Feather name="radio" size={18} color={l.status === 'live' ? c.danger : c.dark ? c.accent : c.brand3} />
                          <View style={{ flex: 1 }}><Txt w={700} size={14} lines={1}>{l.title}</Txt><Muted size={12}>{fmtDhaka(l.starts_at)}</Muted></View>
                          {l.status === 'live' && <Pill tone="danger" label={t('liveNow')} />}
                        </View>
                      ))}
                    </FadeIn>
                  )}

                  <SectionHeader title={`${t('lessons')} · ${videos.length}`} />
                  {videos.length === 0 && <Muted>{t('noLessons')}</Muted>}
                  {videos.map((v, i) => {
                    const p = pctOf(v.watched_progress);
                    const playable = !!co.can_watch && !!v.video_url;
                    const done = p >= 95;
                    return (
                      <FadeIn key={v.id} index={i}>
                        <Pressable onPress={playable ? () => play(co, v) : undefined}
                          style={({ pressed }) => [s.lesson, { backgroundColor: pressed && playable ? c.pressed : c.raised, borderColor: c.line }]}>
                          <View style={[s.lessonIdx, { backgroundColor: done ? c.success : playable ? c.tabActiveBg : c.surface, borderColor: c.line }]}>
                            {done ? <Feather name="check" size={16} color="#fff" /> : playable ? <Feather name="play" size={14} color={c.dark ? c.accent : c.brand1} /> : <Feather name="lock" size={14} color={c.muted} />}
                          </View>
                          <View style={{ flex: 1 }}>
                            <Txt w={600} size={14} lines={2}>{v.lesson_order}. {v.title}</Txt>
                            <Muted size={12}>{v.duration_min} {t('min')}{!co.can_watch ? ` · ${t('enrollToWatch')}` : p > 0 && !done ? ` · ${Math.round(p)}%` : done ? ` · ${t('watched')}` : ''}</Muted>
                          </View>
                        </Pressable>
                      </FadeIn>
                    );
                  })}
                </View>
              </Animated.ScrollView>

              {(canEnroll || (co.is_enrolled && next) || co.completed) && (
                <View style={[s.cta, { paddingBottom: insets.bottom + 14, backgroundColor: c.raised, borderTopColor: c.line }]}>
                  {canEnroll ? (
                    <>
                      <View><Muted size={12}>{isFree(co) ? t('free') : t('price').split(' ')[0]}</Muted><Txt w={800} size={22}>{priceLabel(co)}</Txt></View>
                      <Button title={isFree(co) ? t('enrollFree') : t('enrollFor')} icon="plus-circle" onPress={() => enroll(co)} loading={busy} style={{ flex: 1 }} />
                    </>
                  ) : co.completed ? (
                    <Button title={t('viewCertificate')} icon="award" variant="secondary" onPress={() => navigation.navigate('Certificate', { courseId: co.id })} style={{ flex: 1 }} />
                  ) : next && co.can_watch && next.video_url ? (
                    <Button title={`${t('continueLearning')} · ${next.lesson_order}`} icon="play" onPress={() => play(co, next)} style={{ flex: 1 }} />
                  ) : null}
                </View>
              )}
            </>
          );
        }}
      </DataView>
    </View>
  );
}

function Meta({ icon, text }: { icon: string; text: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Feather name={icon} size={14} color={c.accent} />
      <Txt w={600} size={13} color={c.heroMuted}>{text}</Txt>
    </View>
  );
}

const s = StyleSheet.create({
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 5, borderBottomWidth: StyleSheet.hairlineWidth },
  back: { position: 'absolute', left: 14, zIndex: 10, width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  lesson: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 1, marginBottom: 8 },
  lessonIdx: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 1, marginBottom: 8 },
  cta: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16, paddingTop: 14, borderTopWidth: 1, elevation: 16 },
});
