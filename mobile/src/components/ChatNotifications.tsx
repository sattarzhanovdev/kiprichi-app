import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { chatColors } from '@/api/chat';
import { get } from '@/api/client';
import { T, toast } from '@/components/ui';
import { useSession } from '@/stores/session';
import { mock } from '@/components/Mockup';

type Incoming = { id: string; conversation_id: string; created_at: string; read_at: string | null };
type Unread = { count: number; latest: Incoming | null };

export function useChatUnread(poll = false) {
  const access = useSession((state) => state.access);
  return useQuery({
    queryKey: ['chat', access, 'unread'],
    queryFn: () => get<Unread>('/chat/unread/'),
    enabled: !!access,
    refetchInterval: poll ? 1200 : false,
  });
}

export function ChatNotifications() {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const access = useSession((state) => state.access);
  const accountId = useSession((state) => state.account?.id);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const unread = useChatUnread(foreground);
  const previous = useRef<{ account?: string; latest: Incoming | null } | undefined>(undefined);

  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => setForeground(state === 'active'));
    return () => listener.remove();
  }, []);
  const refetch = unread.refetch;
  useEffect(() => {
    if (foreground && access) void refetch();
  }, [access, foreground, refetch]);

  useEffect(() => {
    if (!access) {
      previous.current = undefined;
      return;
    }
    if (!foreground || !unread.data) return;
    const latest = unread.data.latest;
    const last = previous.current;
    previous.current = { account: accountId, latest };
    if (!last || last.account !== accountId || !latest || last.latest?.id === latest.id) return;
    if (last.latest && latest.created_at < last.latest.created_at) return;
    const path = `/messages/${latest.conversation_id}`;
    void queryClient.invalidateQueries({ queryKey: ['chat', access, 'inbox'], exact: true });
    void queryClient.invalidateQueries({ queryKey: ['chat', access, latest.conversation_id], exact: true });
    if (latest.read_at || pathname === path) return;
    toast('Новое сообщение', 'Открыть', () =>
      router.push({ pathname: '/messages/[id]', params: { id: latest.conversation_id } }));
  }, [access, accountId, foreground, pathname, queryClient, router, unread.data]);

  return null;
}

export function ChatBadge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <View accessible accessibilityLabel={`Непрочитанных: ${count}`} style={styles.badge}>
      <T v="micro" color={chatColors.white} style={styles.count}>{count > 99 ? '99+' : count}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { backgroundColor: mock.accent, borderWidth: 1.5, borderColor: chatColors.white, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, justifyContent: 'center', alignItems: 'center' },
  count: { fontVariant: ['tabular-nums'] },
});
