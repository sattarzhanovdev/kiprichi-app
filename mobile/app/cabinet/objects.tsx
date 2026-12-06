import { useInfiniteQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Eye, MapPin, Search, Users } from 'lucide-react-native';
import React, { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { get } from '@/api/client';
import { ArtEmpty, ArtTile, Chip, Fab, Panel, PillTabs, TabHeader, Tone } from '@/components/MockKit';
import { mock } from '@/components/Mockup';
import { TextInput, KeyboardDoneBar, Loader, T, tabular } from '@/components/ui';
import { useBusinessRole } from '@/lib/cabinet';
import { LISTING_STATUS, money } from '@/lib/format';
import { colors, inputType } from '@/theme/tokens';

const FILTERS = [
  { key: 'all', label: 'Все' },
  { key: 'PUBLISHED', label: 'В каталоге' },
  { key: 'PENDING', label: 'На модерации' },
  { key: 'none', label: 'Не опубликованы' },
  { key: 'PAUSED,REJECTED', label: 'Сняты / отказ' },
  { key: 'ARCHIVED', label: 'Архив' },
];

const statusTone: Record<string, Tone> = { success: 'green', warning: 'accent', danger: 'red', neutral: 'muted' };

/** R-02: мои объекты (CRM). Внутренние поля видны только здесь. */
export default function Objects() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { role } = useBusinessRole();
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
    <View style={{ flex: 1, backgroundColor: mock.paper, paddingTop: insets.top }}>
      <TabHeader caption="CRM" title={role === 'COMPANY' ? 'Портфель' : 'Объекты'} />
      <View style={st.search}>
        <Search color={mock.muted} size={17} />
        <TextInput value={q} onChangeText={setQ} placeholder="Адрес, название, собственник" placeholderTextColor={mock.muted}
          returnKeyType="search" inputAccessoryViewID="kb-objects" style={[inputType.bodySm, { flex: 1, marginLeft: 8 }]} />
        <KeyboardDoneBar id="kb-objects" />
      </View>
      <PillTabs value={f} items={FILTERS} onChange={setF} />
      {list.isLoading ? <Loader /> : (
        <FlatList
          data={items}
          keyExtractor={(i: any) => i.id}
          contentContainerStyle={{ padding: 20, paddingBottom: 110, gap: 10 }}
          refreshing={list.isRefetching}
          onRefresh={list.refetch}
          keyboardDismissMode="on-drag"
          onEndReached={() => list.hasNextPage && list.fetchNextPage()}
          renderItem={({ item }) => {
            const cover = item.media.find((m: any) => m.is_cover) || item.media[0];
            const status = item.listing ? LISTING_STATUS[item.listing.status] || { label: item.listing.status, tone: 'neutral' } : null;
            return (
              <Panel onPress={() => router.push(`/b2b/property/${item.id}`)} style={st.card}>
                {cover?.url ? <Image source={{ uri: cover.url }} style={st.cover} contentFit="cover" /> :
                  <ArtTile name="house" size={92} style={{ backgroundColor: mock.paper }} />}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                    {status ? <Chip label={status.label} t={statusTone[status.tone]} /> : <Chip label="Черновик CRM" />}
                    {item.exclusive ? <Chip label="Эксклюзив" t="accent" /> : null}
                  </View>
                  <T v="subheading" weight={600} style={[tabular, { marginTop: 6 }]}>{item.price ? money(item.price, item.currency) : 'Цена не указана'}</T>
                  <View style={st.line}>
                    <MapPin size={12} color={mock.muted} />
                    <T v="caption" color={mock.muted} numberOfLines={1} style={{ flex: 1 }}>{[item.title || item.category_name, item.address].filter(Boolean).join(' · ')}</T>
                  </View>
                  <View style={[st.line, { gap: 10 }]}>
                    {item.listing ? <View style={st.line}><Eye size={12} color={mock.muted} /><T v="caption" color={mock.muted}>{item.listing.views_count}</T></View> : null}
                    <View style={st.line}><Users size={12} color={mock.muted} /><T v="caption" color={mock.muted}>{item.leads_count} лид.</T></View>
                    <View style={[st.line, { flex: 1 }]}>
                      <View style={st.progress}><View style={[st.progressFill, { width: `${item.completeness_pct}%` }]} /></View>
                      <T v="caption" color={mock.muted}>{item.completeness_pct}%</T>
                    </View>
                  </View>
                </View>
              </Panel>
            );
          }}
          ListEmptyComponent={<ArtEmpty art="plans" title="Объектов нет" text="Добавьте объект — он появится в CRM, а в каталог попадёт после публикации" action="Добавить объект" onAction={() => router.push('/b2b/property/new')} />}
        />
      )}
      <Fab label="Добавить объект" onPress={() => router.push('/b2b/property/new')} />
    </View>
  );
}

const st = StyleSheet.create({
  search: { marginHorizontal: 20, marginBottom: 12, minHeight: 46, borderRadius: 24, backgroundColor: colors.paper, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 },
  card: { flexDirection: 'row', gap: 12, padding: 10 },
  cover: { width: 92, height: 92, borderRadius: 11, backgroundColor: mock.track },
  line: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  progress: { flex: 1, height: 5, borderRadius: 3, backgroundColor: mock.track, overflow: 'hidden' },
  progressFill: { height: 5, borderRadius: 3, backgroundColor: mock.accent },
});
