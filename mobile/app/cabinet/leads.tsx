import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Alert, FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { del, get } from '@/api/client';
import { LeadEditSheet } from '@/components/LeadEditSheet';
import { SwipeActions } from '@/components/SwipeActions';
import { ArtEmpty, Chip, Fab, Panel, PillTabs, TabHeader } from '@/components/MockKit';
import { mock } from '@/components/Mockup';
import { Avatar, Loader, T, toast } from '@/components/ui';
import { SOURCE_TAG, useBusinessRole } from '@/lib/cabinet';
import { ago, STAGES } from '@/lib/format';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

const STAGE_KEYS = ['NEW', 'FIRST_CONTACT', 'VIEWING', 'NEGOTIATION', 'WON', 'LOST'];

/** R-20: лиды по этапам воронки. */
export default function Leads() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { role } = useBusinessRole();
  const route = useLocalSearchParams<{ stage?: string; source?: string }>();
  const workspaceId = useSession((state) => state.cabinet.workspaceId);
  const [selection, setSelection] = useState<{ routeStage?: string; stage: string }>();
  const stage = selection && selection.routeStage === route.stage ? selection.stage : route.stage ?? 'NEW';
  const q = useInfiniteQuery({
    queryKey: ['leads', workspaceId, stage, route.source],
    queryFn: ({ pageParam }) => get('/crm/leads/', { stage, source: route.source, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (l: any) => l.next || undefined,
  });
  const items = q.data?.pages.flatMap((p: any) => p.results) ?? [];
  const qc = useQueryClient();
  const [editing, setEditing] = useState<any>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['leads'] });
  const confirmDelete = (l: any) => Alert.alert('Удалить лид?', `${l.contact.name}. История по лиду удалится, контакт клиента останется в базе.`, [
    { text: 'Отмена', style: 'cancel' },
    {
      text: 'Удалить', style: 'destructive', onPress: async () => {
        try {
          await del(`/crm/leads/${l.id}/`);
          refresh();
        } catch (e: any) {
          toast(e?.message || 'Не удалось удалить лид');
        }
      },
    },
  ]);
  const counts = q.data?.pages[0]?.counts || {};
  const title = route.source === 'COMPLEX_FORM' ? 'Заявки по ЖК' : role === 'COMPANY' ? 'Сделки' : role === 'REALTOR' ? 'Лиды' : 'Заявки';
  return (
    <View style={{ flex: 1, backgroundColor: mock.paper, paddingTop: insets.top }}>
      <TabHeader caption="Воронка продаж" title={title} />
      <PillTabs value={stage} onChange={(value) => setSelection({ stage: value, routeStage: route.stage })}
        items={STAGE_KEYS.map((k) => ({ key: k, label: STAGES[k], count: route.source ? undefined : counts[k] }))} />
      {q.isLoading ? <Loader /> : (
        <FlatList
          data={items}
          keyExtractor={(l: any) => l.id}
          contentContainerStyle={{ padding: 20, paddingBottom: 110, gap: 8 }}
          refreshing={q.isRefetching}
          onRefresh={q.refetch}
          onEndReached={() => q.hasNextPage && q.fetchNextPage()}
          renderItem={({ item: l }) => (
            <SwipeActions onEdit={() => setEditing(l)} onDelete={() => confirmDelete(l)}>
            <Panel onPress={() => router.push(`/b2b/lead/${l.id}`)} style={{ flexDirection: 'row', padding: 14 }}>
              <Avatar name={l.contact.name} size={44} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <T v="body" weight={600} color={colors.ink} style={{ flex: 1 }} numberOfLines={1}>{l.contact.name}</T>
                  <T v="caption" color={mock.muted}>{ago(l.created_at)}</T>
                </View>
                <T v="caption" color={mock.muted} numberOfLines={1}>{l.summary || l.listing_title || 'Без описания'}</T>
                <View style={{ flexDirection: 'row', gap: 6, marginTop: 7, flexWrap: 'wrap' }}>
                  <Chip label={SOURCE_TAG[l.source] || l.source_label} t="blue" />
                  {l.deal_amount ? <Chip label={`${Math.round(l.deal_amount).toLocaleString('ru')} $`} t="green" /> : null}
                </View>
              </View>
            </Panel>
            </SwipeActions>
          )}
          ListEmptyComponent={<ArtEmpty art="man" title="Здесь пусто" text="Лиды появляются, когда клиент из каталога передаёт контакт, или когда вы фиксируете обращение вручную" />}
        />
      )}
      <Fab label="Зафиксировать обращение" onPress={() => router.push('/b2b/new-lead')} />
      <LeadEditSheet lead={editing} onClose={() => setEditing(null)} onSaved={refresh} />
    </View>
  );
}
