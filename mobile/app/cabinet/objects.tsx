import { useInfiniteQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { FileText, Plus, Search } from 'lucide-react-native';
import React, { useState } from 'react';
import { FlatList, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { get } from '@/api/client';
import { EmptyState, KeyboardDoneBar, Loader, StatusBadge, T, Tabs, Tag, tabular } from '@/components/ui';
import { money } from '@/lib/format';
import { colors, inputType, radius } from '@/theme/tokens';

const FILTERS = [
  { key: 'all', label: 'Все' },
  { key: 'PUBLISHED', label: 'В каталоге' },
  { key: 'PENDING', label: 'На модерации' },
  { key: 'none', label: 'Не опубликованы' },
  { key: 'PAUSED,REJECTED', label: 'Сняты / отказ' },
  { key: 'ARCHIVED', label: 'Архив' },
];

/** R-02: мои объекты (CRM). Внутренние поля видны только здесь. */
export default function Objects() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [f, setF] = useState('all');
  const [q, setQ] = useState('');
  const list = useInfiniteQuery({
    queryKey: ['crm-properties', f, q],
    queryFn: ({ pageParam }) => get('/properties/', { cabinet: 'b2b', publication: f === 'all' ? undefined : f, q: q || undefined, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (l: any) => l.next || undefined,
  });
  const items = list.data?.pages.flatMap((p: any) => p.results) ?? [];
  return (
    <View style={{ flex: 1, backgroundColor: colors.paper, paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, paddingBottom: 8 }}>
        <T v="title" style={{ flex: 1 }}>Объекты</T>
        <Pressable onPress={() => router.push('/b2b/property/new')} style={{ width: 44, height: 44, borderRadius: radius.button, backgroundColor: colors.ember, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Добавить объект">
          <Plus color={colors.paper} size={24} />
        </Pressable>
      </View>
      <View style={{ marginHorizontal: 16, height: 44, borderRadius: radius.input, backgroundColor: colors.fog, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, marginBottom: 8 }}>
        <Search color={colors.steel} size={18} />
        <TextInput value={q} onChangeText={setQ} placeholder="Адрес, название, собственник" placeholderTextColor={colors.steel} returnKeyType="search" inputAccessoryViewID="kb-objects" style={[inputType.bodySm, { flex: 1, marginLeft: 8 }]} />
        <KeyboardDoneBar id="kb-objects" />
      </View>
      <Tabs value={f} items={FILTERS} onChange={setF} />
      {list.isLoading ? <Loader /> : (
        <FlatList
          data={items}
          keyExtractor={(i: any) => i.id}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          refreshing={list.isRefetching}
          onRefresh={list.refetch}
          keyboardDismissMode="on-drag"
          onEndReached={() => list.hasNextPage && list.fetchNextPage()}
          renderItem={({ item }) => {
            const cover = item.media.find((m: any) => m.is_cover) || item.media[0];
            return (
              <Pressable onPress={() => router.push(`/b2b/property/${item.id}`)} style={{ flexDirection: 'row', gap: 12, borderWidth: 1, borderColor: colors.mist, borderRadius: radius.card, padding: 12 }}>
                <Image source={{ uri: cover?.url }} style={{ width: 88, height: 88, borderRadius: radius.card, backgroundColor: colors.fog }} contentFit="cover" />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {item.listing ? <StatusBadge status={item.listing.status} /> : <Tag label="Не опубликован" />}
                    {item.exclusive ? <Tag label="Эксклюзив" tone="ember" /> : null}
                  </View>
                  <T v="subheading" weight={600} style={[tabular, { marginTop: 4 }]}>{item.price ? money(item.price, item.currency) : '—'}</T>
                  <T v="bodySm" numberOfLines={1}>{item.title || item.category_name} · {item.address}</T>
                  <T v="caption">{item.listing ? `${item.listing.views_count} просмотров · ` : ''}{item.leads_count} лидов · заполнено {item.completeness_pct}%</T>
                </View>
              </Pressable>
            );
          }}
          ListEmptyComponent={<EmptyState icon={<FileText color={colors.steel} size={48} strokeWidth={1.5} />} title="Объектов нет" text="Добавьте объект — он появится в CRM, а в каталог попадёт после публикации" action="Добавить объект" onAction={() => router.push('/b2b/property/new')} />}
        />
      )}
    </View>
  );
}
