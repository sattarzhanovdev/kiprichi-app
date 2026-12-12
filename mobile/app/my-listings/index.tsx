import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { FileText, Plus } from 'lucide-react-native';
import React from 'react';
import { FlatList, View } from 'react-native';

import { get } from '@/api/client';
import { Button, EmptyState, Header, Loader, ProgressSteps, Screen, StatusBadge, T, Tag, tabular } from '@/components/ui';
import { money } from '@/lib/format';
import { colors, radius } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

/** SELL-01: мои объявления частного лица + лимит бесплатных публикаций. */
export default function MyListings() {
  const router = useRouter();
  const list = useQuery({ queryKey: ['my-properties'], queryFn: () => get('/properties/', { page_size: 50 }, { b2c: true }) });
  const quota = useQuery({ queryKey: ['quota'], queryFn: () => get('/me/listing-quota/', undefined, { b2c: true }) });
  const q = quota.data;
  return (
    <Screen scroll={false} header={<Header title="Мои объявления" />} footer={<Button title="Разместить объявление" icon={<Plus color={colors.paper} size={20} />} onPress={() => router.push('/sell')} />}>
      {q ? (
        <View style={{ margin: 16, backgroundColor: colors.fog, borderRadius: radius.card, padding: 16 }}>
          <View style={{ flexDirection: 'row', marginBottom: 10 }}>
            <T v="body" weight={500} style={{ flex: 1 }}>{q.kind === 'plan' ? `Тариф ${q.plan}` : 'Бесплатные публикации'}</T>
            <T v="body" style={tabular}>{q.used} / {q.limit}</T>
          </View>
          <ProgressSteps step={Math.min(q.used, q.limit)} total={Math.max(q.limit, 1)} />
          {q.used >= q.limit ? <T v="caption" style={{ marginTop: 8 }}>Лимит исчерпан — следующий слот за {q.extra_bonus_cost} кирпичей или {money(q.extra_price, 'KGS')}</T> : null}
        </View>
      ) : null}
      {list.isLoading ? <Loader /> : (
        <FlatList
          data={list.data?.results || []}
          keyExtractor={(i: any) => i.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 12 }}
          refreshing={list.isRefetching}
          onRefresh={list.refetch}
          renderItem={({ item }) => {
            const cover = item.media.find((m: any) => m.is_cover) || item.media[0];
            return (
              <Pressable onPress={() => (item.listing ? router.push(`/my-listings/${item.id}`) : router.push({ pathname: '/sell/[id]', params: { id: item.id } }))} style={{ flexDirection: 'row', gap: 12, borderWidth: 1, borderColor: colors.mist, borderRadius: radius.card, padding: 12 }}>
                <Image source={{ uri: cover?.url }} style={{ width: 96, height: 96, borderRadius: radius.card, backgroundColor: colors.fog }} contentFit="cover" />
                <View style={{ flex: 1 }}>
                  {item.listing ? <StatusBadge status={item.listing.status} /> : <Tag label="Черновик" />}
                  <T v="subheading" weight={600} style={[tabular, { marginTop: 6 }]}>{item.price ? money(item.price, item.currency) : 'Без цены'}</T>
                  <T v="bodySm" numberOfLines={1}>{item.title || item.category_name}</T>
                  {item.listing?.status === 'PUBLISHED' ? <T v="caption">{item.listing.views_count} просмотров · {item.listing.favorites_count} в избранном</T> : null}
                  {item.listing?.status === 'REJECTED' ? <T v="caption" color={colors.danger} numberOfLines={2}>{item.listing.rejection_reason}: {item.listing.rejection_comment}</T> : null}
                </View>
              </Pressable>
            );
          }}
          ListEmptyComponent={<EmptyState icon={<FileText color={colors.steel} size={48} strokeWidth={1.5} />} title="У вас пока нет объявлений" text="Разместите квартиру или дом — первые публикации бесплатно" />}
        />
      )}
    </Screen>
  );
}
