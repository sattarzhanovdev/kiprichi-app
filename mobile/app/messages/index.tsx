import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { get } from '@/api/client';
import { chatColors, Conversation } from '@/api/chat';
import { ChatBadge, useChatUnread } from '@/components/ChatNotifications';
import { mock } from '@/components/Mockup';
import { Pressable } from '@/components/Pressable';
import { Avatar, Chip, EmptyState, ErrorState, Header, Loader, Screen, T, tabular } from '@/components/ui';
import { date, money } from '@/lib/format';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

const ALL = '__all';

/**
 * Сообщения по макету «Корректировки»: фильтры по типу недвижимости сверху; в строке — фото/лого, имя,
 * последнее сообщение, тип объекта, справа район и цена.
 */
export default function Inbox() {
  const router = useRouter();
  const access = useSession((state) => state.access);
  const business = useSession((state) => state.cabinet.kind === 'b2b');
  const requireAuth = useSession((state) => state.requireAuth);
  const unread = useChatUnread();
  const [filter, setFilter] = useState(ALL);
  const conversations = useQuery({
    queryKey: ['chat', access, 'inbox'],
    queryFn: () => get<Conversation[]>('/chat/'),
    enabled: !!access,
    refetchInterval: 5000,
  });
  const types = useMemo(() => {
    const seen = new Map<string, string>();
    for (const c of conversations.data ?? []) {
      const l = c.listing;
      if (l?.category_code && !seen.has(l.category_code)) seen.set(l.category_code, l.category_label || l.category_code);
    }
    return [...seen.entries()];
  }, [conversations.data]);
  const shown = (conversations.data ?? []).filter((c) => filter === ALL || c.listing?.category_code === filter);

  return (
    <Screen header={<Header title="Сообщения" right={<ChatBadge count={unread.data?.count ?? 0} />} />}
      style={{ backgroundColor: chatColors.canvas }} refreshing={conversations.isRefetching}
      onRefresh={() => {
        if (access) void Promise.all([conversations.refetch(), unread.refetch()]);
      }}>
      {!access ? <EmptyState title="Войдите, чтобы открыть сообщения" action="Войти" onAction={() => requireAuth(() => {})} />
        : conversations.isPending ? <Loader />
        : conversations.error ? <ErrorState error={conversations.error} onRetry={conversations.refetch} />
        : !conversations.data?.length ? <EmptyState title="Пока нет сообщений"
          text={business ? 'Здесь появятся чаты с клиентами.' : 'Откройте объявление и нажмите «Написать».'} />
        : <>
          {types.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginBottom: 14 }}
              contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
              <Chip label="Все" selected={filter === ALL} onPress={() => setFilter(ALL)} />
              {types.map(([code, label]) => <Chip key={code} label={label} selected={filter === code} onPress={() => setFilter(code)} />)}
            </ScrollView>
          ) : null}
          <View style={{ gap: 10 }}>
            {shown.map((item) => <ConversationRow key={item.id} item={item}
              onPress={() => router.push({ pathname: '/messages/[id]', params: { id: item.id } })} />)}
            {!shown.length ? <T v="bodySm" center style={{ marginTop: 24 }}>В этой категории пока нет чатов</T> : null}
          </View>
        </>}
    </Screen>
  );
}

function ConversationRow({ item, onPress }: { item: Conversation; onPress: () => void }) {
  const l = item.listing;
  const unread = item.unread_count > 0;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={s.card}>
      <View style={s.top}>
        <Avatar name={item.peer.name} uri={item.peer.photo ?? undefined} size={44} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={s.line}>
            <T v="body" weight={600} color={colors.ink} numberOfLines={1} style={{ flex: 1 }}>{item.peer.name}</T>
            {l ? <T v="body" weight={600} color={colors.ink} style={tabular}>{money(l.price, l.currency)}</T> : null}
          </View>
          <T v="bodySm" weight={unread ? 600 : 400} color={unread ? colors.ink : colors.graphite} numberOfLines={1}>
            {item.last_message || l?.title || item.subject}
          </T>
        </View>
      </View>
      <View style={s.bottom}>
        {l?.category_label ? <View style={s.type}><T v="micro" weight={600} color={mock.accent}>{l.category_label}</T></View>
          : <View style={s.type}><T v="micro" weight={600} color={mock.accent}>{item.subject}</T></View>}
        <T v="caption" numberOfLines={1} style={{ flex: 1 }}>{l?.district_name ? `${l.district_name} р-н` : l?.title ?? ''}</T>
        {item.updated_at ? <T v="caption">{date(item.updated_at)}</T> : null}
        <ChatBadge count={item.unread_count} />
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.paper, borderRadius: 20, padding: 14, gap: 10 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 56 },
  type: { backgroundColor: mock.tint, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
});
