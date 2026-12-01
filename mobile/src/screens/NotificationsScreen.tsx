import React, { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { Notifications } from '../api/endpoints';
import { errorMessage } from '../api/client';
import type { AppNotification, NotificationList } from '../api/types';
import { useApi } from '../hooks/useApi';
import { Button, DataView, FadeIn, Muted, Screen, Txt } from '../components/ui';
import { useT } from '../i18n';
import { useColors } from '../theme';
import { timeAgo } from '../utils/format';

const iconFor = (type: string) => (/live/i.test(type) ? 'radio' : /cert/i.test(type) ? 'award' : /enrol/i.test(type) ? 'book-open' : /teacher|applic/i.test(type) ? 'briefcase' : /report/i.test(type) ? 'flag' : 'bell');

// The inbox is read from the API every time (ADR-006: nothing cached on the phone).
export default function NotificationsScreen() {
  const t = useT();
  const c = useColors();
  const state = useApi(() => Notifications.list());
  const [busy, setBusy] = useState(false);

  const markAll = async () => {
    setBusy(true);
    try { await Notifications.markRead(); state.reload(); }
    catch (e) { Alert.alert(t('markAllRead'), errorMessage(e)); }
    finally { setBusy(false); }
  };
  const open = async (n: AppNotification) => {
    if (n.is_read) return;
    try { await Notifications.markRead(n.id); state.reload(); } catch { /* the list stays as it was */ }
  };

  return (
    <Screen onRefresh={state.reload} refreshing={false}>
      <DataView state={state} isEmpty={(d: NotificationList) => d.items.length === 0} empty={{ icon: 'bell', title: t('noNotifications') }}>
        {(d: NotificationList) => (
          <>
            {d.unread > 0 && <Button small variant="soft" icon="check-square" title={`${t('markAllRead')} (${d.unread})`} onPress={markAll} loading={busy} style={{ alignSelf: 'flex-end', marginBottom: 12 }} />}
            {d.items.map((n, i) => (
              <FadeIn key={n.id} index={i}>
                <Pressable onPress={() => open(n)}
                  style={({ pressed }) => ({ flexDirection: 'row', gap: 12, padding: 14, borderRadius: 18, borderWidth: 1, marginBottom: 8,
                    borderColor: n.is_read ? c.line : (c.dark ? '#3d5a2a' : '#cfe59a'),
                    backgroundColor: pressed ? c.pressed : n.is_read ? c.raised : (c.dark ? '#1c2b22' : '#f4fbe3') })}>
                  <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: n.is_read ? c.surface : c.tabActiveBg }}>
                    <Feather name={iconFor(n.type)} size={18} color={c.dark ? c.accent : c.brand1} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Txt w={n.is_read ? 600 : 800} size={14} style={{ flex: 1 }}>{n.title}</Txt>
                      {!n.is_read && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.danger }} />}
                    </View>
                    <Txt size={13} style={{ marginTop: 2 }}>{n.body}</Txt>
                    <Muted size={11} style={{ marginTop: 4 }}>{timeAgo(n.created_at)}</Muted>
                  </View>
                </Pressable>
              </FadeIn>
            ))}
          </>
        )}
      </DataView>
    </Screen>
  );
}
