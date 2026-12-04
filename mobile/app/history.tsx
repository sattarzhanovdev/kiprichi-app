import { useQuery } from '@tanstack/react-query';
import { Clock } from 'lucide-react-native';
import React from 'react';
import { Dimensions, FlatList } from 'react-native';

import { del, get } from '@/api/client';
import { ListingCard } from '@/components/ListingCard';
import { Button, EmptyState, Header, Loader, Screen } from '@/components/ui';
import { colors } from '@/theme/tokens';

const W = Dimensions.get('window').width;

/** C-33: история просмотров. */
export default function History() {
  const q = useQuery({ queryKey: ['history'], queryFn: () => get('/me/history/', undefined, { b2c: true }) });
  const items = q.data?.results || [];
  return (
    <Screen scroll={false} header={<Header title="История просмотров" right={items.length ? <Button title="Очистить" variant="ghost" onPress={async () => { await del('/me/history/', undefined, { b2c: true }); q.refetch(); }} /> : null} />}>
      {q.isLoading ? <Loader /> : (
        <FlatList
          data={items}
          keyExtractor={(i: any) => i.id}
          contentContainerStyle={{ padding: 16, gap: 28 }}
          renderItem={({ item }) => <ListingCard item={item} width={W - 32} />}
          ListEmptyComponent={<EmptyState icon={<Clock color={colors.steel} size={48} strokeWidth={1.5} />} title="Вы ещё ничего не смотрели" />}
        />
      )}
    </Screen>
  );
}
