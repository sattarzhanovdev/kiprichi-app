import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

import { get, post } from '@/api/client';
import { ArtEmpty, ArtName, ArtTile, Chip, Panel, Tone } from '@/components/MockKit';
import { Button, Header, Loader, Screen, T, toast } from '@/components/ui';
import { dmy } from '@/lib/format';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

/** ROLE-05: статус заявки на роль. При одобрении — переход в B2B-кабинет. */
export default function RoleStatus() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const s = useSession();
  const apps = useQuery({ queryKey: ['role-apps'], queryFn: () => get('/roles/applications/', undefined, { b2c: true }), refetchInterval: 15000 });
  if (apps.isLoading) return <View style={{ flex: 1, backgroundColor: colors.canvas }}><Loader /></View>;
  const a = (apps.data || []).find((x: any) => x.id === id) || (apps.data || []).find((x: any) => x.status !== 'DRAFT');
  if (!a) return (
    <Screen header={<Header title="Заявка" />}>
      <ArtEmpty art="folders" title="Заявок пока нет" text="Подключите роль риелтора, агентства, компании или застройщика" action="Подать заявку" onAction={() => router.replace('/role')} />
    </Screen>
  );

  const openCabinet = async () => {
    const c = await get('/me/cabinets/', undefined, { b2c: true });
    const b2b = c.cabinets.find((x: any) => x.kind === 'b2b' && x.status === 'APPROVED');
    if (!b2b) return toast('Кабинет ещё не готов');
    await post('/me/cabinets/', { key: b2b.key }, { b2c: true });
    await s.setCabinet({ key: b2b.key, kind: 'b2b', workspaceId: b2b.workspace_id, title: b2b.title });
    qc.clear();
    router.replace('/cabinet');
  };

  const view = ({
    PENDING: ['plans', 'accent', 'На проверке', 'Заявка на проверке', `Отправлена ${dmy(a.submitted_at)}. Обычно проверка занимает 1 рабочий день.`],
    NEEDS_INFO: ['folders', 'accent', 'Нужны уточнения', 'Нужны уточнения', a.decision_comment],
    APPROVED: ['villa', 'green', 'Одобрено', 'Роль подтверждена!', 'Профессиональный кабинет готов к работе.'],
    REJECTED: ['chalet', 'red', 'Отклонено', 'Заявка отклонена', a.decision_comment],
    REVOKED: ['chalet', 'red', 'Отозвано', 'Роль отозвана', a.decision_comment],
    DRAFT: ['blocks', 'muted', 'Черновик', 'Черновик заявки', 'Заполните анкету и отправьте на проверку'],
  } as Record<string, [ArtName, Tone, string, string, string | undefined]>)[a.status as string];
  const [art, t, chip, title, text] = view;
  return (
    <Screen header={<Header title="Статус заявки" />} refreshing={apps.isRefetching} onRefresh={apps.refetch}
      footer={a.status === 'APPROVED' ? <Button title="Перейти в кабинет" onPress={openCabinet} /> : ['NEEDS_INFO', 'REJECTED', 'DRAFT'].includes(a.status) ? <Button title={a.status === 'REJECTED' ? 'Подать повторно' : 'Дополнить заявку'} onPress={() => router.push({ pathname: '/role/[id]', params: { id: a.id } })} /> : undefined}>
      <View style={{ alignItems: 'center', marginTop: 28 }}>
        <ArtTile name={art} size={128} />
        <View style={{ marginTop: 18 }}><Chip label={chip} t={t} /></View>
        <T v="display" center style={{ marginTop: 10, fontSize: 28, lineHeight: 34 }}>{title}</T>
        {text ? <T v="bodySm" color={colors.muted} center style={{ marginTop: 8, paddingHorizontal: 12 }}>{text}</T> : null}
      </View>
      <Panel style={{ marginTop: 28, padding: 16, flexDirection: 'row', gap: 8 }}>
        {['Анкета', 'Проверка', 'Решение'].map((st, i) => {
          const done = i === 0 || (i === 1 && a.status !== 'DRAFT') || (i === 2 && ['APPROVED', 'REJECTED', 'REVOKED'].includes(a.status));
          return (
            <View key={st} style={{ flex: 1 }}>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: done ? colors.ember : colors.warmTile }} />
              <T v="caption" weight={done ? 600 : 500} color={done ? colors.ink : colors.muted} style={{ marginTop: 8 }}>{i + 1}. {st}</T>
            </View>
          );
        })}
      </Panel>
      <Panel style={{ marginTop: 12, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <ArtTile name="house" size={48} style={{ backgroundColor: colors.canvas, shadowOpacity: 0 }} />
        <T v="bodySm" color={colors.muted} style={{ flex: 1 }}>Пока заявка на проверке, вы можете пользоваться приложением как покупатель.</T>
      </Panel>
    </Screen>
  );
}
