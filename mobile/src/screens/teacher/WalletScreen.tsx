import React from 'react';
import { View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { WalletApi } from '../../api/endpoints';
import type { Wallet } from '../../api/types';
import { useApi } from '../../hooks/useApi';
import { useReloadOnFocus } from '../../hooks/useReloadOnFocus';
import { DataView, Eyebrow, FadeIn, Hero, Muted, Screen, SectionHeader, SkeletonCards, StateView, TabHeader, Txt } from '../../components/ui';
import { useT } from '../../i18n';
import { useColors } from '../../theme';
import { shortDate, taka } from '../../utils/format';

// Real numbers from GET /api/wallet (the DB owns the balance - ADR-006). Withdrawals are not
// offered yet: they need a payout method (Phase 5 payments), so no button pretends otherwise.
export default function WalletScreen() {
  const t = useT();
  const c = useColors();
  const state = useApi(() => WalletApi.get());
  useReloadOnFocus(state.reload);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TabHeader title={t('wallet')} />
      <Screen onRefresh={state.reload} refreshing={false}>
        <DataView state={state} skeleton={<SkeletonCards hero count={2} />}>
          {(w: Wallet) => (
            <>
              <FadeIn>
                <Hero style={{ paddingVertical: 28 }}>
                  <Eyebrow color={c.accent}>{t('balance')}</Eyebrow>
                  <Txt w={800} size={38} color={c.heroText} style={{ marginTop: 6, letterSpacing: -1.5 }}>{taka(w.balance)}</Txt>
                  <View style={{ flexDirection: 'row', gap: 24, marginTop: 18 }}>
                    <View><Txt size={12} color={c.heroMuted}>{t('totalEarned')}</Txt><Txt w={700} size={16} color={c.heroText}>{taka(w.total_earned)}</Txt></View>
                    <View><Txt size={12} color={c.heroMuted}>{t('withdrawn')}</Txt><Txt w={700} size={16} color={c.heroText}>{taka(w.total_withdrawn)}</Txt></View>
                  </View>
                </Hero>
              </FadeIn>
              <SectionHeader title={t('recentActivity')} />
              {w.transactions.length === 0 ? (
                <StateView icon="trending-up" title={t('noTransactions')} body={t('noTransactionsBody')} />
              ) : (
                w.transactions.map((tx, i) => {
                  const credit = tx.type === 'credit';
                  return (
                    <FadeIn key={tx.id} index={i}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.raised, marginBottom: 8 }}>
                        <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: credit ? c.successBg : c.dangerBg }}>
                          <Feather name={credit ? 'arrow-down-left' : 'arrow-up-right'} size={18} color={credit ? c.success : c.danger} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Txt w={600} size={14} lines={1}>{tx.description || (credit ? 'Credit' : 'Debit')}</Txt>
                          <Muted size={12}>{shortDate(tx.created_at)}</Muted>
                        </View>
                        <Txt w={800} size={15} color={credit ? c.success : c.danger}>{credit ? '+' : '−'}{taka(tx.amount)}</Txt>
                      </View>
                    </FadeIn>
                  );
                })
              )}
            </>
          )}
        </DataView>
      </Screen>
    </View>
  );
}
