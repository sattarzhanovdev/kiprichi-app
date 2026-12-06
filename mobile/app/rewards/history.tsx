import { useInfiniteQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { get } from '@/api/client';
import { ArtEmpty } from '@/components/MockKit';
import { Header, Loader, Screen, Segmented, T, tabular } from '@/components/ui';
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
      <View style={{ paddingHorizontal: 20, paddingVertical: 12 }}>
        <Segmented value={kind} onChange={setKind} options={[{ value: 'all', label: 'Все' }, { value: 'earn', label: 'Начисления' }, { value: 'spend', label: 'Списания' }]} />
      </View>
      {q.isLoading ? <Loader /> : (
        <FlatList
          data={items}
          keyExtractor={(e: any) => e.id}
          onEndReached={() => q.hasNextPage && q.fetchNextPage()}
          contentContainerStyle={{ paddingHorizontal: 20 }}
          renderItem={({ item: e }) => (
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }}>
              <View style={{ flex: 1 }}>
                <T v="body">{e.title || e.kind}</T>
                <T v="caption" color={colors.muted}>{date(e.created_at, true)}</T>
              </View>
              <T v="subheading" weight={600} style={tabular} color={e.amount > 0 ? colors.success : colors.ink}>{e.amount > 0 ? '+' : '−'}{num(Math.abs(e.amount))}</T>
            </View>
          )}
          ListEmptyComponent={<ArtEmpty art="bricks" title="Операций пока нет" text="Здесь появятся начисления и списания кирпичей" />}
        />
      )}
    </Screen>
  );
}
