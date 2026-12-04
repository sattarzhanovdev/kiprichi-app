import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Users } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';

import { get, post } from '@/api/client';
import { Button, ErrorState, Header, Loader, Screen, T, toast } from '@/components/ui';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

const ROLE: Record<string, string> = { OWNER: 'Руководитель', MANAGER: 'Менеджер команды', REALTOR: 'Риелтор', ASSISTANT: 'Ассистент', OBSERVER: 'Наблюдатель' };

/** ROLE-06: принятие приглашения в организацию (deep link /invite/{code}). */
export default function Invite() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const router = useRouter();
  const { requireAuth, access } = useSession();
  const q = useQuery({ queryKey: ['invite', code], queryFn: () => get(`/invitations/${code}/accept/`, undefined, { b2c: true }), enabled: !!access });
  const [loading, setLoading] = useState(false);
  if (!access) return <Screen header={<Header />}><T v="title">Приглашение в команду</T><Button title="Войти, чтобы принять" style={{ marginTop: 24 }} onPress={() => requireAuth(() => q.refetch())} /></Screen>;
  if (q.isLoading) return <Loader />;
  if (q.error) return <Screen header={<Header />}><ErrorState error={q.error} /></Screen>;
  const accept = async () => {
    setLoading(true);
    try {
      await post(`/invitations/${code}/accept/`, {}, { b2c: true });
      toast('Вы в команде! Переключитесь в кабинет организации');
      router.replace('/role/status');
    } catch (e: any) { toast(e.message); } finally { setLoading(false); }
  };
  return (
    <Screen header={<Header />} footer={<Button title="Принять приглашение" onPress={accept} loading={loading} disabled={q.data.accepted} />}>
      <View style={{ alignItems: 'center', marginTop: 48 }}>
        <Users color={colors.ember} size={56} strokeWidth={1.5} />
        <T v="title" center style={{ marginTop: 24 }}>{q.data.organization}</T>
        <T v="body" color={colors.graphite} center style={{ marginTop: 8 }}>приглашает вас на роль «{ROLE[q.data.org_role]}»</T>
      </View>
    </Screen>
  );
}
