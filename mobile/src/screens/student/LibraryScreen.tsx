import React, { useMemo, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { Books, Me } from '../../api/endpoints';
import { errorMessage } from '../../api/client';
import type { Book } from '../../api/types';
import { useApi } from '../../hooks/useApi';
import { Button, Chip, CoverArt, DataView, FadeIn, Muted, Pill, Screen, Segmented, TabHeader, Txt } from '../../components/ui';
import { useT } from '../../i18n';
import { useColors } from '../../theme';
import { taka } from '../../utils/format';

type Sort = 'new' | 'low' | 'high';
export default function LibraryScreen() {
  const t = useT();
  const c = useColors();
  const state = useApi(() => Books.list());
  const mine = useApi(() => Me.analytics());
  const [view, setView] = useState<'browse' | 'mine'>('browse');
  const [sort, setSort] = useState<Sort>('new');
  const [buying, setBuying] = useState<number | null>(null);
  // Purchases come back as { book_id, title, author, amount } (GetStudentDashboard), one row per purchase.
  const shelf = useMemo(() => {
    const seen = new Map<number, Book>();
    for (const p of (mine.data?.purchases ?? []) as any[]) {
      const id = Number(p.book_id ?? p.id);
      if (!seen.has(id)) seen.set(id, { id, title: p.title, author: p.author, price: p.amount ?? p.price ?? 0 });
    }
    return [...seen.values()];
  }, [mine.data]);
  const owned = useMemo(() => new Set(shelf.map((b) => b.id)), [shelf]);

  const buy = (b: Book) => Alert.alert(b.title, `${taka(b.price)}\n\n${t('testPurchase')}`, [
    { text: t('cancel'), style: 'cancel' },
    { text: t('buy'), onPress: async () => {
      setBuying(b.id);
      try {
        // Sandbox flow: the API records the purchase without payment (known gap 2, Phase 5).
        await Books.purchase(b.id);
        Alert.alert('✓', `"${b.title}" ${t('purchased').toLowerCase()}.`);
        state.reload(); mine.reload();
      } catch (e) { Alert.alert(t('buy'), errorMessage(e)); }
      finally { setBuying(null); }
    } },
  ]);

  const sorted = (list: Book[]) => [...list].sort((a, b) => (sort === 'low' ? Number(a.price) - Number(b.price) : sort === 'high' ? Number(b.price) - Number(a.price) : b.id - a.id));

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TabHeader title={t('library')} />
      <Screen onRefresh={() => { state.reload(); mine.reload(); }} refreshing={false}>
        <Segmented value={view} onChange={setView} options={[{ value: 'browse', label: t('books') }, { value: 'mine', label: `${t('library')} (${owned.size})` }]} />
        {view === 'browse' && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12, marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
            <Chip label="Newest" active={sort === 'new'} onPress={() => setSort('new')} icon="clock" />
            <Chip label="Price ↑" active={sort === 'low'} onPress={() => setSort('low')} />
            <Chip label="Price ↓" active={sort === 'high'} onPress={() => setSort('high')} />
          </ScrollView>
        )}
        <View style={{ height: 14 }} />
        <DataView state={state} isEmpty={(d: Book[]) => d.length === 0} empty={{ icon: 'book', title: t('empty') }}>
          {(books: Book[]) => {
            const list = view === 'mine' ? shelf : sorted(books);
            if (list.length === 0) return <Muted style={{ textAlign: 'center', marginTop: 40 }}>{t('empty')}</Muted>;
            return (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
                {list.map((b, i) => {
                  const has = owned.has(b.id);
                  return (
                    <FadeIn key={b.id} index={i} style={{ width: '48%', marginBottom: 14 }}>
                      <View style={{ borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.raised, padding: 10 }}>
                        <CoverArt seed={b.title + (b.author ?? '')} fill height={170} r={14} icon="book" />
                        {has && <View style={{ position: 'absolute', top: 18, left: 18 }}><Pill tone="accent" icon="check" label={t('library')} /></View>}
                        <Txt w={700} size={14} lines={2} style={{ marginTop: 10, minHeight: 38 }}>{b.title}</Txt>
                        <Muted size={12}>{b.author}</Muted>
                        {view === 'browse' && (
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
                            <Txt w={800} size={15}>{taka(b.price)}</Txt>
                            {b.stock === 0 ? <Pill tone="danger" label={t('outOfStock')} />
                              : <Button small variant={has ? 'ghost' : 'primary'} title={t('buy')} onPress={() => buy(b)} loading={buying === b.id} />}
                          </View>
                        )}
                      </View>
                    </FadeIn>
                  );
                })}
              </View>
            );
          }}
        </DataView>
      </Screen>
    </View>
  );
}
