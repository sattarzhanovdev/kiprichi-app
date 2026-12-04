import { useInfiniteQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Users } from 'lucide-react-native';
import React, { useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';

import { get } from '@/api/client';
import { Avatar, Button, EmptyState, Header, Input, Loader, Screen, T } from '@/components/ui';
import { formatPhone } from '@/lib/format';
import { colors } from '@/theme/tokens';

/** R-22: клиенты (контакты CRM). */
export default function Clients() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const list = useInfiniteQuery({
    queryKey: ['contacts', q],
    queryFn: ({ pageParam }) => get('/crm/contacts/', { q: q || undefined, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (l: any) => l.next || undefined,
  });
  const items = list.data?.pages.flatMap((p: any) => p.results) ?? [];
  return (
    <Screen scroll={false} header={<Header title="Клиенты" />} footer={<Button title="Новый клиент" onPress={() => router.push('/b2b/client/new')} />}>
      <View style={{ paddingHorizontal: 16, paddingTop: 8 }}><Input value={q} onChangeText={setQ} placeholder="Имя или телефон" /></View>
      {list.isLoading ? <Loader /> : (
        <FlatList
          keyboardDismissMode="on-drag"
          data={items}
          keyExtractor={(c: any) => c.id}
          contentContainerStyle={{ paddingHorizontal: 16 }}
          onEndReached={() => list.hasNextPage && list.fetchNextPage()}
          renderItem={({ item: c }) => (
            <Pressable onPress={() => router.push(`/b2b/client/${c.id}`)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.fog }}>
              <Avatar name={c.name} size={44} />
              <View style={{ marginLeft: 12, flex: 1 }}>
                <T v="subheading">{c.name}</T>
                <T v="bodySm">{formatPhone(c.phone)} · лидов: {c.leads_count}</T>
              </View>
            </Pressable>
          )}
          ListEmptyComponent={<EmptyState icon={<Users color={colors.steel} size={48} strokeWidth={1.5} />} title="Клиентов пока нет" />}
        />
      )}
    </Screen>
  );
}
