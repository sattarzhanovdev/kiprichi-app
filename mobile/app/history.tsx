import { useQuery } from '@tanstack/react-query';
import { Clock, SlidersHorizontal } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Alert, Dimensions, FlatList, ScrollView, StyleSheet, View } from 'react-native';

import { del, get } from '@/api/client';
import { ListingCard } from '@/components/ListingCard';
import { mock } from '@/components/Mockup';
import { Pressable } from '@/components/Pressable';
import { Button, Chip, EmptyState, Header, Input, Loader, Screen, Sheet, T } from '@/components/ui';
import { colors } from '@/theme/tokens';

const W = Dimensions.get('window').width;
const PERIODS = [
  { key: 'all', label: 'Всё время', days: 0 },
  { key: 'today', label: 'Сегодня', days: 1 },
  { key: 'week', label: 'Неделя', days: 7 },
  { key: 'month', label: 'Месяц', days: 30 },
] as const;
type Period = (typeof PERIODS)[number]['key'];
type Filters = { priceFrom: string; priceTo: string; district: string | null; period: Period };
const EMPTY: Filters = { priceFrom: '', priceTo: '', district: null, period: 'all' };

/** C-33: история просмотров. Две кнопки — «Фильтр» (цена, район, дата и период) и «Очистить». */
export default function History() {
  const q = useQuery({ queryKey: ['history'], queryFn: () => get('/me/history/', undefined, { b2c: true }) });
  const items: any[] = useMemo(() => q.data?.results || [], [q.data]);
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [draft, setDraft] = useState<Filters>(EMPTY);
  const [open, setOpen] = useState(false);
  const [now] = useState(() => Date.now());
  const districts = useMemo(() => [...new Set(items.map((i) => i.district_name).filter(Boolean))] as string[], [items]);
  const active = (filters.priceFrom ? 1 : 0) + (filters.priceTo ? 1 : 0) + (filters.district ? 1 : 0) + (filters.period !== 'all' ? 1 : 0);
  const shown = items.filter((i) => {
    const price = Number(i.price_usd ?? i.price);
    if (filters.priceFrom && price < Number(filters.priceFrom)) return false;
    if (filters.priceTo && price > Number(filters.priceTo)) return false;
    if (filters.district && i.district_name !== filters.district) return false;
    const days = PERIODS.find((p) => p.key === filters.period)?.days;
    if (days && i.viewed_at && now - new Date(i.viewed_at).getTime() > days * 86400000) return false;
    return true;
  });
  const clear = () => Alert.alert('Очистить историю?', 'Все просмотренные объявления пропадут из списка.', [
    { text: 'Отмена', style: 'cancel' },
    { text: 'Очистить', style: 'destructive', onPress: async () => { await del('/me/history/', undefined, { b2c: true }); q.refetch(); } },
  ]);

  return (
    <Screen scroll={false} header={<Header title="История просмотров" />}>
      {items.length ? (
        <View style={s.actions}>
          <Pressable onPress={() => { setDraft(filters); setOpen(true); }} style={[s.pill, active ? s.pillOn : null]} accessibilityRole="button"
            accessibilityLabel={active ? `Фильтр, выбрано: ${active}` : 'Фильтр'}>
            <SlidersHorizontal size={15} color={active ? colors.paper : colors.ink} strokeWidth={1.9} />
            <T v="bodySm" weight={600} color={active ? colors.paper : colors.ink}>{active ? `Фильтр · ${active}` : 'Фильтр'}</T>
          </Pressable>
          <Pressable onPress={clear} style={s.pill} accessibilityRole="button">
            <T v="bodySm" weight={600} color={colors.ink}>Очистить</T>
          </Pressable>
        </View>
      ) : null}
      {q.isLoading ? <Loader /> : (
        <FlatList
          data={shown}
          keyExtractor={(i: any) => i.id}
          contentContainerStyle={{ padding: 16, gap: 28 }}
          renderItem={({ item }) => <ListingCard item={item} width={W - 32} />}
          ListEmptyComponent={items.length
            ? <EmptyState title="Ничего не нашлось" text="Измените условия фильтра" action="Сбросить фильтр" onAction={() => setFilters(EMPTY)} />
            : <EmptyState icon={<Clock color={colors.steel} size={48} strokeWidth={1.5} />} title="Вы ещё ничего не смотрели" />}
        />
      )}
      <Sheet visible={open} onClose={() => setOpen(false)} title="Фильтр">
        <ScrollView style={{ maxHeight: 520 }} keyboardShouldPersistTaps="handled">
          <T v="subheading" style={s.label}>Цена, $</T>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Input placeholder="от" keyboardType="number-pad" value={draft.priceFrom} style={{ flex: 1 }}
              onChangeText={(v) => setDraft({ ...draft, priceFrom: v.replace(/\D/g, '') })} />
            <Input placeholder="до" keyboardType="number-pad" value={draft.priceTo} style={{ flex: 1 }}
              onChangeText={(v) => setDraft({ ...draft, priceTo: v.replace(/\D/g, '') })} />
          </View>
          {districts.length ? <>
            <T v="subheading" style={s.label}>Район</T>
            <View style={s.wrap}>
              <Chip label="Любой" selected={!draft.district} onPress={() => setDraft({ ...draft, district: null })} />
              {districts.map((d) => <Chip key={d} label={d} selected={draft.district === d} onPress={() => setDraft({ ...draft, district: d })} />)}
            </View>
          </> : null}
          <T v="subheading" style={s.label}>Дата и период просмотра</T>
          <View style={s.wrap}>
            {PERIODS.map((p) => <Chip key={p.key} label={p.label} selected={draft.period === p.key} onPress={() => setDraft({ ...draft, period: p.key })} />)}
          </View>
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
          <Button title="Сбросить" variant="secondary" style={{ flex: 1 }} onPress={() => setDraft(EMPTY)} />
          <Button title="Показать" style={{ flex: 1 }} onPress={() => { setFilters(draft); setOpen(false); }} />
        </View>
      </Sheet>
    </Screen>
  );
}

const s = StyleSheet.create({
  actions: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 4 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 36, paddingHorizontal: 14, borderRadius: 18,
    backgroundColor: colors.paper, borderWidth: StyleSheet.hairlineWidth, borderColor: mock.line },
  pillOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  label: { marginTop: 18, marginBottom: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
