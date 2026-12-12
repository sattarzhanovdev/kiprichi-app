import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Bookmark, Map as MapIcon, Search as SearchIcon, SlidersHorizontal, X } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { Dimensions, FlatList, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { get, post } from '@/api/client';
import { ListingCard } from '@/components/ListingCard';
import { TextInput, Button, Chip, EmptyState, KeyboardDoneBar, ErrorState, Input, Radio, Sheet, Skeleton, T, toast } from '@/components/ui';
import { track } from '@/lib/analytics';
import { useCategories } from '@/lib/hooks';
import { describe, filtersCount, toQuery, useSearch } from '@/stores/search';
import { useSession } from '@/stores/session';
import { colors, inputType, radius } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

const W = Dimensions.get('window').width;
const SORTS = [
  { value: 'default', label: 'По умолчанию' },
  { value: 'new', label: 'Сначала новые' },
  { value: 'price_asc', label: 'Сначала дешевле' },
  { value: 'price_desc', label: 'Сначала дороже' },
  { value: 'price_m2', label: 'Цена за м²' },
];

/** C-02: поиск — список результатов с подсказками, сортировкой, фильтрами и сохранением (C-05). */
export default function SearchScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const { filters, set, replace } = useSearch();
  const { cityId, requireAuth } = useSession();
  const cats = useCategories();
  const [text, setText] = useState(filters.q || '');
  const [typing, setTyping] = useState(focus === '1');
  const [sortOpen, setSortOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const query = useMemo(() => toQuery(filters, cityId), [filters, cityId]);

  useEffect(() => setText(filters.q || ''), [filters.q]);

  const list = useInfiniteQuery({
    queryKey: ['search', query],
    queryFn: ({ pageParam }) => get('/catalog/listings/', { ...query, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: any) => last.next || undefined,
  });
  const suggest = useQuery({
    queryKey: ['suggest', text],
    queryFn: () => get('/geo/suggest/', { q: text }),
    enabled: typing && text.length >= 2,
  });
  const items = list.data?.pages.flatMap((p: any) => p.results) ?? [];
  const catMap = Object.fromEntries((cats.data || []).map((c: any) => [c.code, c.name]));
  const fc = filtersCount(filters);

  const applyText = (q: string) => {
    set({ q: q || undefined });
    setTyping(false);
    track('search', undefined, { q });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas, paddingTop: insets.top }}>
      {/* Строка поиска */}
      <View style={{ paddingHorizontal: 16, paddingTop: 8, flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1, height: 52, borderRadius: radius.input, backgroundColor: colors.fog, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 }}>
          <SearchIcon color={colors.steel} size={20} />
          <TextInput
            value={text}
            onChangeText={setText}
            onFocus={() => setTyping(true)}
            onSubmitEditing={() => applyText(text)}
            autoFocus={focus === '1'}
            placeholder="Район, ЖК, улица…"
            placeholderTextColor={colors.steel}
            returnKeyType="search"
            inputAccessoryViewID="kb-search"
            style={[inputType.body, { flex: 1, marginLeft: 10 }]}
          />
          {text ? <Pressable onPress={() => { setText(''); applyText(''); }} hitSlop={8}><X color={colors.steel} size={18} /></Pressable> : null}
        </View>
        <Pressable onPress={() => router.push('/map')} style={{ width: 52, height: 52, borderRadius: radius.input, backgroundColor: colors.fog, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="На карте">
          <MapIcon color={colors.ink} size={22} strokeWidth={1.75} />
        </Pressable>
      </View>

      {typing ? (
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ padding: 16 }}>
          {(suggest.data || []).map((s: any) => (
            <Pressable
              key={s.type + s.id}
              onPress={() => {
                setTyping(false);
                if (s.type === 'district') { replace({ ...filters, district: [s.id], q: undefined }); setText(s.title); }
                else if (s.type === 'complex') router.push(`/complex/${s.id}`);
                else applyText(s.title);
              }}
              style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.fog }}
            >
              <T v="body">{s.title}</T>
              <T v="caption">{s.subtitle}</T>
            </Pressable>
          ))}
          {text.length >= 2 ? <Button title={`Искать «${text}»`} variant="secondary" style={{ marginTop: 16 }} onPress={() => applyText(text)} /> : <T v="bodySm">Начните вводить район, ЖК или улицу</T>}
        </ScrollView>
      ) : (
        <>
          {/* Сделка, фильтры, сортировка */}
          <View style={{ height: 52, marginTop: 12, zIndex: 2, backgroundColor: colors.canvas }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, alignItems: 'center' }}>
            <Chip label={fc ? `Фильтры · ${fc}` : 'Фильтры'} selected={fc > 0} icon={<SlidersHorizontal size={16} color={fc ? colors.ember : colors.ink} />} onPress={() => router.push('/filters')} />
            <Chip label="Купить" selected={filters.deal !== 'RENT'} onPress={() => set({ deal: 'SALE' })} />
            <Chip label="Снять" selected={filters.deal === 'RENT'} onPress={() => set({ deal: 'RENT' })} />
            {(cats.data || []).slice(0, 4).map((c: any) => (
              <Chip key={c.code} label={c.name} selected={filters.category === c.code} onPress={() => set({ category: filters.category === c.code ? undefined : c.code })} />
            ))}
          </ScrollView>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, zIndex: 2, backgroundColor: colors.canvas }}>
            <T v="bodySm" style={{ flex: 1 }}>{list.isLoading ? 'Ищем…' : `${items.length}${list.hasNextPage ? '+' : ''} объектов`}</T>
            <Pressable onPress={() => setSortOpen(true)} hitSlop={8}><T v="bodySm" weight={500} color={colors.ink}>{SORTS.find((x) => x.value === (filters.sort || 'default'))?.label}</T></Pressable>
            <Pressable onPress={() => requireAuth(() => setSaveOpen(true), 'Войдите, чтобы сохранять поиски')} hitSlop={8} style={{ marginLeft: 16 }} accessibilityLabel="Сохранить поиск">
              <Bookmark color={colors.ink} size={20} strokeWidth={1.75} />
            </Pressable>
          </View>
          {list.error ? <ErrorState error={list.error} onRetry={list.refetch} /> : (
            <FlatList
          keyboardDismissMode="on-drag"
              style={{ flex: 1 }}
              data={items}
              keyExtractor={(i: any) => i.id}
              contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 28 }}
              renderItem={({ item }) => <ListingCard item={item} width={W - 32} />}
              onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
              onEndReachedThreshold={0.6}
              refreshing={list.isRefetching}
              onRefresh={list.refetch}
              ListEmptyComponent={list.isLoading ? (
                <View>{[0, 1].map((k) => <View key={k} style={{ marginBottom: 24 }}><Skeleton h={(W - 32) * 0.75} r={12} /><Skeleton w={160} h={22} style={{ marginTop: 12 }} /></View>)}</View>
              ) : (
                <EmptyState icon={<SearchIcon color={colors.steel} size={48} strokeWidth={1.5} />} title="Ничего не нашли" text="Попробуйте изменить фильтры или сохраните поиск — сообщим о новых объектах" action="Сбросить фильтры" secondary onAction={() => replace({ deal: filters.deal })} />
              )}
            />
          )}
        </>
      )}

      <Sheet visible={sortOpen} onClose={() => setSortOpen(false)} title="Сортировка">
        {SORTS.map((o) => <Radio key={o.value} label={o.label} selected={(filters.sort || 'default') === o.value} onPress={() => { set({ sort: o.value === 'default' ? undefined : o.value }); setSortOpen(false); }} />)}
      </Sheet>
      <KeyboardDoneBar id="kb-search" />
      <SaveSearchSheet visible={saveOpen} onClose={() => setSaveOpen(false)} defaultName={describe(filters, catMap)} params={toQuery(filters, cityId)} />
    </View>
  );
}

/** C-05: сохранение поиска. */
function SaveSearchSheet({ visible, onClose, defaultName, params }: { visible: boolean; onClose: () => void; defaultName: string; params: any }) {
  const [name, setName] = useState(defaultName);
  const [notify, setNotify] = useState('DAILY');
  const [loading, setLoading] = useState(false);
  useEffect(() => setName(defaultName), [defaultName]);
  const save = async () => {
    setLoading(true);
    try {
      await post('/me/saved-searches/', { name, params, notify }, { b2c: true });
      track('saved_search_created');
      toast('Поиск сохранён');
      onClose();
    } catch (e: any) {
      toast(e.message);
    } finally {
      setLoading(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Сохранить поиск">
      <Input label="Название" value={name} onChangeText={setName} />
      <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8 }}>Уведомления о новых объектах</T>
      {[['INSTANT', 'Сразу'], ['DAILY', 'Раз в день'], ['OFF', 'Не присылать']].map(([v, l]) => (
        <Radio key={v} label={l} selected={notify === v} onPress={() => setNotify(v)} />
      ))}
      <Button title="Сохранить" onPress={save} loading={loading} disabled={!name.trim()} />
    </Sheet>
  );
}
