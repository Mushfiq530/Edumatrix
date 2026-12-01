import React from 'react';
import { Alert, View } from 'react-native';
import { useAuth } from '../auth/AuthContext';
import { Avatar, FadeIn, Hero, Pill, Row, RowGroup, Screen, Segmented, TabHeader, Txt } from '../components/ui';
import { Lang, setLang, useLang, useT } from '../i18n';
import { errorMessage } from '../api/client';
import { useUnread } from '../hooks/useUnread';
import { useColors, useTheme } from '../theme';
import type { ThemeMode } from '../prefs/prefs';
import { getApiBaseUrl } from '../config';

export default function ProfileScreen({ navigation }: any) {
  const { user, signOut, refreshSession } = useAuth();
  const t = useT();
  const c = useColors();
  const lang = useLang();
  const { mode, setMode } = useTheme();
  const unread = useUnread();
  const refresh = async () => {
    try { await refreshSession(); Alert.alert('✓', 'Your account details were refreshed.'); }
    catch (e) { Alert.alert(t('refreshRole'), errorMessage(e)); }
  };
  const confirmSignOut = () => Alert.alert(t('logout'), '', [{ text: t('cancel'), style: 'cancel' }, { text: t('logout'), style: 'destructive', onPress: signOut }]);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TabHeader title={t('profile')} />
      <Screen>
        <FadeIn>
          <Hero style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ borderWidth: 2, borderColor: c.accent, borderRadius: 34, padding: 2 }}><Avatar name={user?.name} size={58} /></View>
            <View style={{ flex: 1 }}>
              <Txt w={800} size={20} color={c.heroText} lines={1}>{user?.name}</Txt>
              <Txt size={13} color={c.heroMuted} lines={1}>{user?.email}</Txt>
              <View style={{ marginTop: 8 }}><Pill tone="accent" label={user?.role ? t(user.role) : ''} /></View>
            </View>
          </Hero>
        </FadeIn>

        <FadeIn index={1}>
          <RowGroup title={t('preferences')}>
            <View style={{ padding: 14, gap: 10 }}>
              <Txt w={600} size={13} muted>{t('language')}</Txt>
              <Segmented<Lang> value={lang} onChange={setLang} options={[{ value: 'en', label: 'English' }, { value: 'bn', label: 'বাংলা' }]} />
              <Txt w={600} size={13} muted style={{ marginTop: 6 }}>{t('theme')}</Txt>
              <Segmented<ThemeMode> value={mode} onChange={setMode} options={[{ value: 'light', label: t('light') }, { value: 'dark', label: t('dark') }, { value: 'system', label: t('system') }]} />
            </View>
          </RowGroup>
        </FadeIn>

        <FadeIn index={2}>
          <RowGroup title={t('account')}>
            <Row icon="bell" label={t('notifications')} onPress={() => navigation.navigate('Notifications')}
              right={unread > 0 ? <Pill tone="danger" label={String(unread)} /> : undefined} />
            {user?.role === 'student' && <Row icon="briefcase" label={t('applyTeach')} onPress={() => navigation.navigate('ApplyTeacher')} />}
            {user?.role === 'student' && <Row icon="refresh-cw" label={t('refreshRole')} onPress={refresh} />}
            <Row icon="lock" label={t('changePassword')} onPress={() => navigation.navigate('ChangePassword')} last />
          </RowGroup>
        </FadeIn>

        <FadeIn index={3}>
          <RowGroup title={t('support')}>
            <Row icon="flag" label={t('reportProblem')} onPress={() => navigation.navigate('Report')} />
            <Row icon="server" label={t('server')} onPress={() => navigation.navigate('Server')}
              right={<Txt muted size={12} lines={1} style={{ maxWidth: 150 }}>{getApiBaseUrl().replace(/^https?:\/\//, '')}</Txt>} last />
          </RowGroup>
        </FadeIn>

        <FadeIn index={4}>
          <RowGroup>
            <Row icon="log-out" label={t('logout')} onPress={confirmSignOut} last={user?.role === 'admin'} />
            {/* Google Play: account deletion must be possible inside the app. Admins are demoted by another admin first. */}
            {user?.role !== 'admin' && <Row icon="trash-2" label={t('deleteAccount')} danger onPress={() => navigation.navigate('DeleteAccount')} last />}
          </RowGroup>
        </FadeIn>
        <Txt muted size={12} center>EduMatrix 1.0</Txt>
      </Screen>
    </View>
  );
}
