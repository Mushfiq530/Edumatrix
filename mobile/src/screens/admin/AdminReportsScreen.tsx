import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { Admin, TeacherApplications } from '../../api/endpoints';
import { errorMessage } from '../../api/client';
import type { Report } from '../../api/types';
import { useApi } from '../../hooks/useApi';
import { Avatar, Button, Card, DataView, FadeIn, Muted, Pill, Screen, Segmented, TabHeader, Txt } from '../../components/ui';
import { useT } from '../../i18n';
import { useColors } from '../../theme';

export default function AdminReportsScreen() {
  const t = useT();
  const c = useColors();
  const [tab, setTab] = useState<'reports' | 'applications'>('reports');
  const reports = useApi(() => Admin.reports(), []);
  const apps = useApi(() => TeacherApplications.list('pending'), []);
  const [busy, setBusy] = useState<string | null>(null);

  const setStatus = async (r: Report, status: string) => {
    setBusy(`r${r.id}${status}`);
    try { await Admin.setReportStatus(r.id, status); reports.reload(); }
    catch (e) { Alert.alert(t('reports'), errorMessage(e)); }
    finally { setBusy(null); }
  };
  const decide = async (id: number, d: 'approved' | 'rejected') => {
    setBusy(`a${id}${d}`);
    try { await TeacherApplications.decide(id, d); apps.reload(); }
    catch (e) { Alert.alert(t('applications'), errorMessage(e)); }
    finally { setBusy(null); }
  };
  const tone = (s: string) => (s === 'resolved' ? 'success' : s === 'in_review' ? 'info' : 'warning') as 'success' | 'info' | 'warning';
  const label = (s: string) => (s === 'resolved' ? t('resolved') : s === 'in_review' ? t('inReview') : t('pending'));

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TabHeader title={t('reports')} />
      <Screen onRefresh={() => (tab === 'reports' ? reports.reload() : apps.reload())} refreshing={false}>
        <Segmented value={tab} onChange={setTab} options={[{ value: 'reports', label: t('reports') }, { value: 'applications', label: t('applications') }]} />
        <View style={{ height: 14 }} />
        {tab === 'reports' ? (
          <DataView state={reports} isEmpty={(d: Report[]) => d.length === 0} empty={{ icon: 'flag', title: t('noReports') }}>
            {(rs: Report[]) => rs.map((r, i) => (
              <FadeIn key={r.id} index={i}>
                <Card>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Txt w={700} size={15} style={{ flex: 1 }}>{r.subject}</Txt>
                    <Pill tone={tone(r.status)} label={label(r.status)} />
                  </View>
                  {r.category ? <Muted size={12} style={{ marginTop: 2 }}>{r.category}</Muted> : null}
                  <Txt size={14} style={{ marginTop: 8 }}>{r.description}</Txt>
                  {r.status !== 'resolved' && (
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                      {r.status === 'pending' && <Button small variant="ghost" icon="eye" title={t('inReview')} loading={busy === `r${r.id}in_review`} onPress={() => setStatus(r, 'in_review')} style={{ flex: 1 }} />}
                      <Button small variant="secondary" icon="check" title={t('resolve')} loading={busy === `r${r.id}resolved`} onPress={() => setStatus(r, 'resolved')} style={{ flex: 1 }} />
                    </View>
                  )}
                </Card>
              </FadeIn>
            ))}
          </DataView>
        ) : (
          <DataView state={apps} isEmpty={(d: any[]) => d.length === 0} empty={{ icon: 'briefcase', title: t('noApplications') }}>
            {(as: any[]) => as.map((a, i) => (
              <FadeIn key={a.id} index={i}>
                <Card>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <Avatar name={a.name ?? `User ${a.user_id}`} size={40} />
                    <View style={{ flex: 1 }}>
                      <Txt w={700} size={15}>{a.name ?? `User #${a.user_id}`}</Txt>
                      {a.email ? <Muted size={12}>{a.email}</Muted> : null}
                    </View>
                  </View>
                  <View style={{ marginTop: 10 }}><Pill tone="info" icon="target" label={a.expertise_area} /></View>
                  <Txt size={14} style={{ marginTop: 8 }}>{a.qualification}</Txt>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                    <Button small variant="secondary" icon="check" title={t('approve')} loading={busy === `a${a.id}approved`} onPress={() => decide(a.id, 'approved')} style={{ flex: 1 }} />
                    <Button small variant="danger" icon="x" title={t('reject')} loading={busy === `a${a.id}rejected`} onPress={() => decide(a.id, 'rejected')} style={{ flex: 1 }} />
                  </View>
                </Card>
              </FadeIn>
            ))}
          </DataView>
        )}
      </Screen>
    </View>
  );
}
