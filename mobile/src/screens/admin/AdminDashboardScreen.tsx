import React from 'react';
import { View } from 'react-native';
import { Admin } from '../../api/endpoints';
import type { AdminStats } from '../../api/types';
import { useApi } from '../../hooks/useApi';
import { useUnread } from '../../hooks/useUnread';
import { useAuth } from '../../auth/AuthContext';
import { DataView, Eyebrow, FadeIn, Hero, IconButton, Screen, SectionHeader, SkeletonCards, StatTile, TabHeader, Txt, Button } from '../../components/ui';
import { useNum, useT } from '../../i18n';
import { useColors } from '../../theme';
import { greetingKey, taka } from '../../utils/format';

export default function AdminDashboardScreen({ navigation }: any) {
  const t = useT();
  const n = useNum();
  const c = useColors();
  const { user } = useAuth();
  const unread = useUnread();
  const state = useApi(() => Admin.stats());
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TabHeader subtitle={`${t(greetingKey())},`} title={(user?.name ?? '').split(' ')[0] || t('admin')}
        right={<IconButton name="bell" badge={unread} onPress={() => navigation.navigate('Notifications')} />} />
      <Screen onRefresh={state.reload} refreshing={false}>
        <DataView state={state} skeleton={<SkeletonCards hero count={2} />}>
          {(s: AdminStats) => (
            <>
              <FadeIn>
                <Hero>
                  <Eyebrow color={c.accent}>{t('overview')}</Eyebrow>
                  <Txt w={800} size={36} color={c.heroText} style={{ marginTop: 6, letterSpacing: -1.5 }}>{n(s.activeToday)}</Txt>
                  <Txt size={14} color={c.heroMuted}>{t('activeToday')}</Txt>
                </Hero>
              </FadeIn>
              <FadeIn index={1} style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
                <StatTile icon="users" value={n(s.totalUsers)} label={t('totalUsers')} />
                <StatTile icon="layers" value={n(s.totalCourses)} label={t('totalCourses')} />
              </FadeIn>
              <FadeIn index={2} style={{ flexDirection: 'row', gap: 10 }}>
                <StatTile icon="book" value={n(s.totalBooks)} label={t('totalBooks')} />
                <StatTile icon="dollar-sign" value={taka(s.totalRevenue)} label={t('totalRevenue')} />
              </FadeIn>
              <SectionHeader title={t('quickActions')} />
              <View style={{ gap: 10 }}>
                <Button title={t('users')} icon="users" variant="soft" onPress={() => navigation.navigate('Users')} />
                <Button title={`${t('reports')} · ${t('applications')}`} icon="flag" variant="soft" onPress={() => navigation.navigate('Reports')} />
              </View>
            </>
          )}
        </DataView>
      </Screen>
    </View>
  );
}
