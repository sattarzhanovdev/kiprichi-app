import { useInfiniteQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ChevronRight, Phone, Search } from 'lucide-react-native';
import React, { useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { get } from '@/api/client';
import { ArtEmpty, Chip, Panel } from '@/components/MockKit';
import { TextInput, Avatar, Button, Header, Loader, Screen, T } from '@/components/ui';
import { formatPhone, plural } from '@/lib/format';
import { colors, inputType } from '@/theme/tokens';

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
      <View style={st.search}>
        <Search size={18} color={colors.muted} strokeWidth={1.6} />
        <TextInput value={q} onChangeText={setQ} placeholder="Имя или телефон" placeholderTextColor={colors.muted}
          style={[inputType.bodySm, { flex: 1 }]} returnKeyType="search" />
      </View>
      {list.isLoading ? <Loader /> : (
        <FlatList
          keyboardDismissMode="on-drag"
          data={items}
          keyExtractor={(c: any) => c.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 24, gap: 10 }}
          onEndReached={() => list.hasNextPage && list.fetchNextPage()}
          renderItem={({ item: c }) => (
            <Panel onPress={() => router.push(`/b2b/client/${c.id}`)} style={st.row}>
              <Avatar name={c.name} size={46} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T v="body" weight={600} color={colors.ink} numberOfLines={1}>{c.name}</T>
                <View style={[st.inline, { marginTop: 2 }]}>
                  <Phone size={12} color={colors.muted} />
                  <T v="caption" color={colors.muted}>{formatPhone(c.phone)}</T>
                </View>
                {c.leads_count ? <View style={{ marginTop: 6 }}>
                  <Chip label={`${c.leads_count} ${plural(c.leads_count, ['лид', 'лида', 'лидов'])}`} t="accent" />
                </View> : null}
              </View>
              <ChevronRight size={18} color={colors.line} />
            </Panel>
          )}
          ListEmptyComponent={<ArtEmpty art="woman" title={q ? 'Никого не нашли' : 'Клиентов пока нет'}
            text={q ? 'Проверьте имя или номер телефона' : 'Добавьте первого клиента — он появится в CRM вместе с лидами'} />}
        />
      )}
    </Screen>
  );
}

const st = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 46, marginHorizontal: 20, marginTop: 4, marginBottom: 12,
    paddingHorizontal: 16, borderRadius: 23, backgroundColor: colors.paper, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingRight: 14 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
