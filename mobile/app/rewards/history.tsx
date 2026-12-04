import { useInfiniteQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { FlatList, View } from 'react-native';

import { get } from '@/api/client';
import { EmptyState, Header, Loader, Screen, Segmented, T, tabular } from '@/components/ui';
import { date, num } from '@/lib/format';
import { colors } from '@/theme/tokens';

/** BON-05: история операций (Ledger). */
export default function LedgerHistory() {
  const [kind, setKind] = useState<'all' | 'earn' | 'spend'>('all');
  const q = useInfiniteQuery({
    queryKey: ['ledger', kind],
    queryFn: ({ pageParam }) => get('/rewards/ledger/', { kind: kind === 'all' ? undefined : kind, cursor: pageParam }, { b2c: true }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (l: any) => l.next || undefined,
  });
  const items = q.data?.pages.flatMap((p: any) => p.results) ?? [];
  return (
    <Screen scroll={false} header={<Header title="История операций" />}>
      <View style={{ padding: 16 }}>
        <Segmented value={kind} onChange={setKind} options={[{ value: 'all', label: 'Все' }, { value: 'earn', label: 'Начисления' }, { value: 'spend', label: 'Списания' }]} />
      </View>
      {q.isLoading ? <Loader /> : (
        <FlatList
          data={items}
          keyExtractor={(e: any) => e.id}
          onEndReached={() => q.hasNextPage && q.fetchNextPage()}
          contentContainerStyle={{ paddingHorizontal: 16 }}
          renderItem={({ item: e }) => (
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.fog }}>
              <View style={{ flex: 1 }}>
                <T v="body">{e.title || e.kind}</T>
                <T v="caption">{date(e.created_at, true)}</T>
              </View>
              <T v="subheading" weight={600} style={tabular} color={e.amount > 0 ? colors.success : colors.ink}>{e.amount > 0 ? '+' : '−'}{num(Math.abs(e.amount))}</T>
            </View>
          )}
          ListEmptyComponent={<EmptyState title="Операций пока нет" />}
        />
      )}
    </Screen>
  );
}
