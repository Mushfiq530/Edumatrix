import React, { useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { Live } from '../../api/endpoints';
import { errorMessage } from '../../api/client';
import type { LiveClass } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { useApi } from '../../hooks/useApi';
import { useReloadOnFocus } from '../../hooks/useReloadOnFocus';
import { Button, Card, DataView, FadeIn, IconButton, Muted, Pill, Screen, Segmented, TabHeader, Txt } from '../../components/ui';
import { useT } from '../../i18n';
import { useColors } from '../../theme';
import { fmtDhaka } from '../../utils/time';

export default function LiveClassesScreen({ navigation }: any) {
  const t = useT();
  const c = useColors();
  const { user } = useAuth();
  const canManage = user?.role === 'teacher' || user?.role === 'admin';
  const [range, setRange] = useState<'upcoming' | 'past'>('upcoming');
  const state = useApi(() => Live.mine(range), [range]);
  useReloadOnFocus(state.reload);
  const [busyId, setBusyId] = useState<string | null>(null);

  const run = async (key: string, title: string, fn: () => Promise<unknown>) => {
    setBusyId(key);
    try { await fn(); state.reload(); }
    catch (e) { Alert.alert(title, errorMessage(e)); }
    finally { setBusyId(null); }
  };
  // The link only exists server-side until the join window opens; POST /join also records attendance.
  const open = (l: LiveClass) => run(`j${l.id}`, t('join'), async () => {
    const { join_url } = await Live.join(l.id);
    await Linking.openURL(join_url);
  });
  const cancel = (l: LiveClass) => Alert.alert(`${t('cancelClass')}?`, 'Enrolled students will be notified.', [
    { text: t('cancel'), style: 'cancel' },
    { text: t('cancelClass'), style: 'destructive', onPress: () => run(`c${l.id}`, t('cancelClass'), () => Live.cancel(l.id)) },
  ]);
  const toneOf = (s: LiveClass['status']) => (s === 'live' ? 'danger' : s === 'scheduled' ? 'info' : s === 'ended' ? 'success' : 'neutral') as 'danger' | 'info' | 'success' | 'neutral';

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TabHeader title={t('liveClasses')} right={canManage ? <IconButton name="plus" onPress={() => navigation.navigate('ScheduleLive')} /> : undefined} />
      <Screen onRefresh={state.reload} refreshing={false}>
        <Segmented value={range} onChange={setRange} options={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'past', label: 'Past' }]} />
        <View style={{ height: 14 }} />
        <DataView state={state} isEmpty={(d: LiveClass[]) => d.length === 0}
          empty={{ icon: 'radio', title: t('noLive'), body: t('noLiveBody'), action: canManage ? t('scheduleLive') : undefined, onAction: canManage ? () => navigation.navigate('ScheduleLive') : undefined }}>
          {(d: LiveClass[]) => d.map((l, i) => {
            const manage = canManage && (l.is_mine || user?.role === 'admin');
            const isLive = l.status === 'live';
            return (
              <FadeIn key={l.id} index={i}>
                <Card style={isLive ? { borderColor: c.danger, borderWidth: 1.5 } : undefined}>
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <View style={{ width: 52, alignItems: 'center', paddingVertical: 8, borderRadius: 14, backgroundColor: isLive ? c.dangerBg : c.tabActiveBg }}>
                      <Feather name={isLive ? 'radio' : 'calendar'} size={20} color={isLive ? c.danger : c.dark ? c.accent : c.brand1} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', gap: 6, marginBottom: 4 }}>
                        <Pill tone={toneOf(l.status)} label={isLive ? t('liveNow') : l.status} />
                        <Pill label={`${l.duration_min} ${t('min')}`} icon="clock" />
                      </View>
                      <Txt w={700} size={15}>{l.title}</Txt>
                      {l.course_title ? <Muted size={12}>{l.course_title}</Muted> : null}
                      <Txt w={600} size={13} style={{ marginTop: 4 }}>{fmtDhaka(l.starts_at)}</Txt>
                      {l.description ? <Muted size={13} style={{ marginTop: 4 }}>{l.description}</Muted> : null}
                    </View>
                  </View>
                  {range === 'upcoming' && (
                    <View style={{ marginTop: 12, gap: 8 }}>
                      {l.can_join
                        ? <Button title={isLive ? t('joinNow') : t('join')} icon="video" variant={isLive ? 'primary' : 'secondary'} onPress={() => open(l)} loading={busyId === `j${l.id}`} />
                        : !manage && <Muted size={12}>{t('joinSoon')}</Muted>}
                      {manage && (
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          {l.status === 'scheduled' && <Button small icon="play" title={t('startClass')} style={{ flex: 1 }} loading={busyId === `s${l.id}`}
                            onPress={() => run(`s${l.id}`, t('startClass'), async () => { const r = await Live.start(l.id); await Linking.openURL((await Live.join(l.id)).join_url); return r; })} />}
                          {isLive && <Button small variant="ghost" icon="square" title={t('endClass')} style={{ flex: 1 }} loading={busyId === `e${l.id}`} onPress={() => run(`e${l.id}`, t('endClass'), () => Live.end(l.id))} />}
                          {(l.status === 'scheduled' || isLive) && <Button small variant="danger" icon="x" title={t('cancel')} loading={busyId === `c${l.id}`} onPress={() => cancel(l)} />}
                        </View>
                      )}
                    </View>
                  )}
                </Card>
              </FadeIn>
            );
          })}
        </DataView>
      </Screen>
    </View>
  );
}
