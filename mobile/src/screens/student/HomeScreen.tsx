import React, { useState } from 'react';
import { FlatList, Pressable, ScrollView, TextInput, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { Categories, Courses, Me } from '../../api/endpoints';
import type { Course } from '../../api/types';
import { useApi } from '../../hooks/useApi';
import { useReloadOnFocus } from '../../hooks/useReloadOnFocus';
import { useUnread } from '../../hooks/useUnread';
import { useAuth } from '../../auth/AuthContext';
import { Button, Chip, DataView, Eyebrow, FadeIn, Hero, IconButton, ProgressBar, Screen, SectionHeader, SkeletonCards, TabHeader, Txt } from '../../components/ui';
import { CourseRow, CourseTile } from '../../components/CourseCards';
import { useT } from '../../i18n';
import { fonts, useColors } from '../../theme';
import { useLang } from '../../i18n';
import { greetingKey } from '../../utils/format';

export default function HomeScreen({ navigation }: any) {
  const t = useT();
  const c = useColors();
  const lang = useLang();
  const { user } = useAuth();
  const unread = useUnread();
  const [q, setQ] = useState('');
  const [applied, setApplied] = useState('');
  const [cat, setCat] = useState<number | undefined>();
  const courses = useApi(() => Courses.list(applied || undefined, cat), [applied, cat]);
  const cats = useApi(() => Categories.list());
  const me = useApi(() => Me.analytics());
  useReloadOnFocus(me.reload);
  const current = me.data?.courses.find((x) => !x.completed && Number(x.progress ?? 0) < 100) ?? null;
  const open = (id: number) => navigation.navigate('CourseDetail', { id });
  const filtering = !!applied || cat !== undefined;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TabHeader subtitle={`${t(greetingKey())},`} title={(user?.name ?? '').split(' ')[0] || t('home')}
        right={<IconButton name="bell" badge={unread} onPress={() => navigation.navigate('Notifications')} />} />
      <Screen onRefresh={() => { courses.reload(); me.reload(); }} refreshing={false}>
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.raised, borderRadius: 16, borderWidth: 1, borderColor: c.line, paddingHorizontal: 14, marginBottom: 16 }}>
          <Feather name="search" size={18} color={c.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder={t('searchPlaceholder')} placeholderTextColor={c.muted} returnKeyType="search"
            onSubmitEditing={() => setApplied(q.trim())} selectionColor={c.brand3}
            style={{ flex: 1, paddingVertical: 13, paddingHorizontal: 10, color: c.text, fontFamily: fonts[lang][400], fontSize: 15 }} />
          {q.length > 0 && <Pressable onPress={() => { setQ(''); setApplied(''); }} hitSlop={10}><Feather name="x-circle" size={18} color={c.muted} /></Pressable>}
        </View>

        {!filtering && (
          <FadeIn>
            <Hero>
              {current ? (
                <>
                  <Eyebrow color={c.accent}>{t('continueLearning')}</Eyebrow>
                  <Txt w={800} size={21} color={c.heroText} lines={2} style={{ marginTop: 8, maxWidth: '85%' }}>{current.title}</Txt>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 }}>
                    <ProgressBar value={Number(current.progress ?? 0)} style={{ flex: 1 }} />
                    <Txt w={800} size={13} color={c.heroText}>{Math.round(Number(current.progress ?? 0))}%</Txt>
                  </View>
                  <Button title={t('continueLearning')} icon="play" variant="secondary" small onPress={() => open(current.id)} style={{ marginTop: 16, alignSelf: 'flex-start' }} />
                </>
              ) : (
                <>
                  <Eyebrow color={c.accent}>{t('tagline')}</Eyebrow>
                  <Txt w={800} size={22} color={c.heroText} style={{ marginTop: 8, maxWidth: '85%' }}>{t('keepGoing')}</Txt>
                  <Txt size={14} color={c.heroMuted} style={{ marginTop: 8, maxWidth: '85%' }}>{t('emptyBody')}</Txt>
                </>
              )}
            </Hero>
          </FadeIn>
        )}

        {(cats.data ?? []).length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginBottom: 6 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
            <Chip label={t('all')} active={cat === undefined} onPress={() => setCat(undefined)} />
            {(cats.data ?? []).map((x) => <Chip key={x.id} label={x.name} active={cat === x.id} onPress={() => setCat(cat === x.id ? undefined : x.id)} />)}
          </ScrollView>
        )}

        <DataView state={courses} isEmpty={(d: Course[]) => d.length === 0} skeleton={<SkeletonCards count={3} />}
          empty={{ icon: 'search', title: t('empty'), body: filtering ? undefined : t('emptyBody') }}>
          {(list: Course[]) => (
            <>
              {!filtering && list.length > 2 && (
                <>
                  <SectionHeader title={t('popular')} />
                  <FlatList horizontal data={list.slice(0, 6)} keyExtractor={(x) => String(x.id)} showsHorizontalScrollIndicator={false}
                    style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingBottom: 8 }}
                    renderItem={({ item, index }) => <FadeIn index={index}><CourseTile course={item} onPress={() => open(item.id)} /></FadeIn>} />
                </>
              )}
              <SectionHeader title={filtering ? `${list.length} ${t('courses').toLowerCase()}` : t('allCourses')} />
              {list.map((x, i) => <FadeIn key={x.id} index={i}><CourseRow course={x} onPress={() => open(x.id)} /></FadeIn>)}
            </>
          )}
        </DataView>
      </Screen>
    </View>
  );
}
