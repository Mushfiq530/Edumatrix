import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { Admin } from '../../api/endpoints';
import { errorMessage } from '../../api/client';
import type { User } from '../../api/types';
import { useApi } from '../../hooks/useApi';
import { Avatar, Button, Chip, DataView, FadeIn, Muted, Pill, Screen, TabHeader, Txt, StateView } from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { useLang, useT } from '../../i18n';
import { fonts, useColors } from '../../theme';

type RoleF = 'all' | 'student' | 'teacher' | 'admin';
export default function AdminUsersScreen() {
  const t = useT();
  const c = useColors();
  const lang = useLang();
  const { user: me } = useAuth();
  const [role, setRole] = useState<RoleF>('all');
  const [q, setQ] = useState('');
  const state = useApi(() => Admin.users(role === 'all' ? undefined : role), [role]);
  const [busy, setBusy] = useState<number | null>(null);
  const toggle = (u: User) => {
    const blocking = u.status !== 'blocked';
    Alert.alert(blocking ? t('block') : t('unblock'), `${u.name} (${u.email})`, [
      { text: t('cancel'), style: 'cancel' },
      { text: blocking ? t('block') : t('unblock'), style: blocking ? 'destructive' : 'default', onPress: async () => {
        setBusy(u.id);
        try { await Admin.setUserStatus(u.id, blocking ? 'blocked' : 'active'); state.reload(); }
        catch (e) { Alert.alert(t('users'), errorMessage(e)); }
        finally { setBusy(null); }
      } },
    ]);
  };
  const ql = q.trim().toLowerCase();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TabHeader title={t('users')} />
      <Screen onRefresh={state.reload} refreshing={false}>
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.raised, borderRadius: 16, borderWidth: 1, borderColor: c.line, paddingHorizontal: 14, marginBottom: 12 }}>
          <Feather name="search" size={18} color={c.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder={t('search')} placeholderTextColor={c.muted} selectionColor={c.brand3}
            style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 10, color: c.text, fontFamily: fonts[lang][400], fontSize: 15 }} />
          {q.length > 0 && <Pressable onPress={() => setQ('')} hitSlop={10}><Feather name="x-circle" size={18} color={c.muted} /></Pressable>}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginBottom: 14 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
          {(['all', 'student', 'teacher', 'admin'] as RoleF[]).map((r) => <Chip key={r} label={t(r)} active={role === r} onPress={() => setRole(r)} />)}
        </ScrollView>
        <DataView state={state} isEmpty={(d: User[]) => d.length === 0} empty={{ icon: 'users', title: t('noUsers') }}>
          {(us: User[]) => {
            const list = us.filter((u) => !ql || u.name.toLowerCase().includes(ql) || (u.email ?? '').toLowerCase().includes(ql));
            if (list.length === 0) return <StateView icon="users" title={t('noUsers')} />;
            return list.map((u, i) => (
              <FadeIn key={u.id} index={i}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, borderWidth: 1, borderColor: c.line, backgroundColor: c.raised, marginBottom: 8 }}>
                  <Avatar name={u.name} size={42} />
                  <View style={{ flex: 1 }}>
                    <Txt w={700} size={14} lines={1}>{u.name}</Txt>
                    <Muted size={12}>{u.email}</Muted>
                    <View style={{ flexDirection: 'row', gap: 6, marginTop: 5 }}>
                      <Pill tone={u.role === 'admin' ? 'accent' : u.role === 'teacher' ? 'info' : 'neutral'} label={t(u.role)} />
                      <Pill tone={u.status === 'blocked' ? 'danger' : 'success'} label={u.status === 'blocked' ? t('blocked') : t('active')} />
                    </View>
                  </View>
                  {u.id !== me?.id && u.role !== 'admin' && (
                    <Button small variant={u.status === 'blocked' ? 'secondary' : 'danger'} title={u.status === 'blocked' ? t('unblock') : t('block')}
                      onPress={() => toggle(u)} loading={busy === u.id} />
                  )}
                </View>
              </FadeIn>
            ));
          }}
        </DataView>
      </Screen>
    </View>
  );
}
