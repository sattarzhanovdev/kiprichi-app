import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CircleCheck, Clock, CircleAlert, CircleX } from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';

import { get, post } from '@/api/client';
import { Button, Header, Loader, Screen, T, toast } from '@/components/ui';
import { dmy } from '@/lib/format';
import { useSession } from '@/stores/session';
import { colors, radius } from '@/theme/tokens';

/** ROLE-05: статус заявки на роль. При одобрении — переход в B2B-кабинет. */
export default function RoleStatus() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const s = useSession();
  const apps = useQuery({ queryKey: ['role-apps'], queryFn: () => get('/roles/applications/', undefined, { b2c: true }), refetchInterval: 15000 });
  if (apps.isLoading) return <Loader />;
  const a = (apps.data || []).find((x: any) => x.id === id) || (apps.data || []).find((x: any) => x.status !== 'DRAFT');
  if (!a) return <Screen header={<Header title="Заявка" />}><T v="body">Заявок нет</T><Button title="Подать заявку" onPress={() => router.replace('/role')} /></Screen>;

  const openCabinet = async () => {
    const c = await get('/me/cabinets/', undefined, { b2c: true });
    const b2b = c.cabinets.find((x: any) => x.kind === 'b2b' && x.status === 'APPROVED');
    if (!b2b) return toast('Кабинет ещё не готов');
    await post('/me/cabinets/', { key: b2b.key }, { b2c: true });
    await s.setCabinet({ key: b2b.key, kind: 'b2b', workspaceId: b2b.workspace_id, title: b2b.title });
    qc.clear();
    router.replace('/cabinet');
  };

  const view = {
    PENDING: [Clock, colors.warning, 'Заявка на проверке', `Отправлена ${dmy(a.submitted_at)}. Обычно проверка занимает 1 рабочий день.`],
    NEEDS_INFO: [CircleAlert, colors.warning, 'Нужны уточнения', a.decision_comment],
    APPROVED: [CircleCheck, colors.success, 'Роль подтверждена!', 'Профессиональный кабинет готов к работе.'],
    REJECTED: [CircleX, colors.danger, 'Заявка отклонена', a.decision_comment],
    REVOKED: [CircleX, colors.danger, 'Роль отозвана', a.decision_comment],
    DRAFT: [Clock, colors.steel, 'Черновик', 'Заполните анкету и отправьте на проверку'],
  }[a.status as string] as any;
  const [Icon, color, title, text] = view;
  return (
    <Screen header={<Header title="Статус заявки" />} refreshing={apps.isRefetching} onRefresh={apps.refetch}
      footer={a.status === 'APPROVED' ? <Button title="Перейти в кабинет" onPress={openCabinet} /> : ['NEEDS_INFO', 'REJECTED', 'DRAFT'].includes(a.status) ? <Button title={a.status === 'REJECTED' ? 'Подать повторно' : 'Дополнить заявку'} onPress={() => router.push({ pathname: '/role/[id]', params: { id: a.id } })} /> : undefined}>
      <View style={{ alignItems: 'center', marginTop: 48 }}>
        <Icon color={color} size={64} strokeWidth={1.5} />
        <T v="title" center style={{ marginTop: 24 }}>{title}</T>
        {text ? <T v="body" color={colors.graphite} center style={{ marginTop: 8 }}>{text}</T> : null}
      </View>
      <View style={{ marginTop: 32, flexDirection: 'row', justifyContent: 'space-between' }}>
        {['Анкета', 'Проверка', 'Решение'].map((st, i) => {
          const done = i === 0 || (i === 1 && a.status !== 'DRAFT') || (i === 2 && ['APPROVED', 'REJECTED'].includes(a.status));
          return (
            <View key={st} style={{ flex: 1, alignItems: 'center' }}>
              <View style={{ width: '90%', height: 4, borderRadius: 2, backgroundColor: done ? colors.ember : colors.fog }} />
              <T v="caption" style={{ marginTop: 6 }}>{st}</T>
            </View>
          );
        })}
      </View>
      <View style={{ backgroundColor: colors.fog, borderRadius: radius.card, padding: 16, marginTop: 24 }}>
        <T v="bodySm">Пока заявка на проверке, вы можете пользоваться приложением как покупатель.</T>
      </View>
    </Screen>
  );
}
