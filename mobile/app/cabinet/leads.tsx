import { useInfiniteQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ListChecks, Plus } from 'lucide-react-native';
import React, { useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { get } from '@/api/client';
import { Avatar, EmptyState, Loader, T, Tabs, Tag } from '@/components/ui';
import { ago, STAGES } from '@/lib/format';
import { colors, radius } from '@/theme/tokens';

const STAGE_KEYS = ['NEW', 'FIRST_CONTACT', 'VIEWING', 'NEGOTIATION', 'WON', 'LOST'];

/** R-20: лиды по этапам воронки. */
export default function Leads() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [stage, setStage] = useState('NEW');
  const q = useInfiniteQuery({
    queryKey: ['leads', stage],
    queryFn: ({ pageParam }) => get('/crm/leads/', { stage, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (l: any) => l.next || undefined,
  });
  const items = q.data?.pages.flatMap((p: any) => p.results) ?? [];
  const counts = q.data?.pages[0]?.counts || {};
  return (
    <View style={{ flex: 1, backgroundColor: colors.paper, paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, paddingBottom: 8 }}>
        <T v="title" style={{ flex: 1 }}>Лиды</T>
        <Pressable onPress={() => router.push('/b2b/new-lead')} style={{ width: 44, height: 44, borderRadius: radius.button, backgroundColor: colors.ember, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Зафиксировать обращение">
          <Plus color={colors.paper} size={24} />
        </Pressable>
      </View>
      <Tabs value={stage} onChange={setStage} items={STAGE_KEYS.map((k) => ({ key: k, label: STAGES[k], count: counts[k] }))} />
      {q.isLoading ? <Loader /> : (
        <FlatList
          data={items}
          keyExtractor={(l: any) => l.id}
          contentContainerStyle={{ paddingHorizontal: 16 }}
          refreshing={q.isRefetching}
          onRefresh={q.refetch}
          onEndReached={() => q.hasNextPage && q.fetchNextPage()}
          renderItem={({ item: l }) => (
            <Pressable onPress={() => router.push(`/b2b/lead/${l.id}`)} style={{ flexDirection: 'row', paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: colors.fog }}>
              <Avatar name={l.contact.name} size={48} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <View style={{ flexDirection: 'row' }}>
                  <T v="subheading" weight={600} style={{ flex: 1 }} numberOfLines={1}>{l.contact.name}</T>
                  <T v="caption">{ago(l.created_at)}</T>
                </View>
                <T v="bodySm" numberOfLines={1}>{l.summary || l.listing_title || '—'}</T>
                <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                  <Tag label={l.source_label} />
                  {l.deal_amount ? <Tag label={`${Math.round(l.deal_amount).toLocaleString('ru')} $`} tone="success" /> : null}
                </View>
              </View>
            </Pressable>
          )}
          ListEmptyComponent={<EmptyState icon={<ListChecks color={colors.steel} size={48} strokeWidth={1.5} />} title="Здесь пусто" text="Лиды появляются, когда клиент из каталога передаёт контакт, или когда вы фиксируете обращение вручную" />}
        />
      )}
    </View>
  );
}
