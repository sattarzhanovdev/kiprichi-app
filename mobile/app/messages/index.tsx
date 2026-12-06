import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

import { get } from '@/api/client';
import { chatColors, Conversation } from '@/api/chat';
import { ChatBadge, useChatUnread } from '@/components/ChatNotifications';
import { Avatar, EmptyState, ErrorState, Header, ListRow, Loader, Screen, T } from '@/components/ui';
import { date } from '@/lib/format';
import { useSession } from '@/stores/session';

export default function Inbox() {
  const router = useRouter();
  const access = useSession((state) => state.access);
  const business = useSession((state) => state.cabinet.kind === 'b2b');
  const requireAuth = useSession((state) => state.requireAuth);
  const unread = useChatUnread();
  const conversations = useQuery({
    queryKey: ['chat', access, 'inbox'],
    queryFn: () => get<Conversation[]>('/chat/'),
    enabled: !!access,
    refetchInterval: 5000,
  });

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
        : <View style={{ backgroundColor: chatColors.white, borderRadius: 20, paddingHorizontal: 12 }}>
          {conversations.data.map((item) => (
            <ListRow key={item.id} title={item.peer.name} subtitle={item.listing?.title ?? item.subject}
              left={<Avatar name={item.peer.name} uri={item.peer.photo ?? undefined} size={46} />}
              right={<View style={{ alignItems: 'flex-end', gap: 4 }}>
                {item.updated_at ? <T v="caption">{date(item.updated_at)}</T> : null}
                <ChatBadge count={item.unread_count} />
              </View>}
              onPress={() => router.push({ pathname: '/messages/[id]', params: { id: item.id } })} />
          ))}
        </View>}
    </Screen>
  );
}
