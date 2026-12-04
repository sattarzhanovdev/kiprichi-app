import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Bell } from 'lucide-react-native';
import React from 'react';
import { FlatList, Pressable, View } from 'react-native';

import { get, post } from '@/api/client';
import { Button, EmptyState, Header, Loader, Screen, T } from '@/components/ui';
import { ago } from '@/lib/format';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

/** C-30: центр уведомлений. Тап открывает тот же маршрут, что и push; при другой роли — сначала смена кабинета. */
export default function Notifications() {
  const router = useRouter();
  const qc = useQueryClient();
  const { cabinet, openCabinets } = useSession();
  const q = useInfiniteQuery({
    queryKey: ['notifications', cabinet.kind],
    queryFn: ({ pageParam }) => get('/me/notifications/', { cursor: pageParam, cabinet: cabinet.kind }, { b2c: true }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (l: any) => l.next || undefined,
  });
  const items = q.data?.pages.flatMap((p: any) => p.results) ?? [];
  const readAll = async () => {
    await post('/me/notifications/read-all/', {}, { b2c: true });
    qc.invalidateQueries({ queryKey: ['notifications'] });
  };
  const open = async (n: any) => {
    post('/me/notifications/read-all/', { ids: [n.id] }, { b2c: true }).then(() => qc.invalidateQueries({ queryKey: ['notifications'] }));
    if (n.cabinet !== cabinet.kind) { openCabinets(true); return; }
    if (n.deep_link) router.push(n.deep_link);
  };
  return (
    <Screen scroll={false} header={<Header title="Уведомления" right={items.some((n: any) => !n.read_at) ? <Button title="Прочитать все" variant="ghost" onPress={readAll} /> : null} />}>
      {q.isLoading ? <Loader /> : (
        <FlatList
          data={items}
          keyExtractor={(n: any) => n.id}
          refreshing={q.isRefetching}
          onRefresh={q.refetch}
          onEndReached={() => q.hasNextPage && q.fetchNextPage()}
          renderItem={({ item: n }) => (
            <Pressable onPress={() => open(n)} style={{ flexDirection: 'row', padding: 16, borderBottomWidth: 1, borderBottomColor: colors.fog, backgroundColor: n.read_at ? colors.paper : colors.fog }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: n.read_at ? 'transparent' : colors.ember, marginTop: 8, marginRight: 12 }} />
              <View style={{ flex: 1 }}>
                <T v="subheading" weight={600}>{n.title}</T>
                {n.body ? <T v="bodySm" style={{ marginTop: 2 }}>{n.body}</T> : null}
                <T v="caption" style={{ marginTop: 4 }}>{ago(n.created_at)}</T>
              </View>
            </Pressable>
          )}
          ListEmptyComponent={<EmptyState icon={<Bell color={colors.steel} size={48} strokeWidth={1.5} />} title="Пока тихо" text="Здесь появятся новости по объявлениям, лидам и бонусам" />}
        />
      )}
    </Screen>
  );
}
