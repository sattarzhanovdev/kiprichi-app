import { useQuery } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { Copy } from 'lucide-react-native';
import React from 'react';
import { Share, View } from 'react-native';

import { get } from '@/api/client';
import { Art, ArtEmpty, BlockTitle, Panel } from '@/components/MockKit';
import { Button, Header, KV, Loader, Screen, T, toast } from '@/components/ui';
import { date } from '@/lib/format';
import { colors, radius } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

const ST: Record<string, string> = { REGISTERED: 'Зарегистрировался', QUALIFIED: 'Выполнил условие', REWARDED: 'Награда начислена', BLOCKED: 'Отклонено' };

/** BON-06: реферальная программа. */
export default function Referral() {
  const q = useQuery({ queryKey: ['referrals'], queryFn: () => get('/rewards/referrals/', undefined, { b2c: true }) });
  if (q.isLoading) return <Loader />;
  const r = q.data;
  if (!r) return <Screen header={<Header title="Пригласить друга" />}><ArtEmpty art="woman" title="Не удалось загрузить" text={q.error?.message} action="Повторить" onAction={() => q.refetch()} /></Screen>;
  return (
    <Screen header={<Header title="Пригласить друга" />} contentStyle={{ paddingHorizontal: 20 }} footer={<Button title="Поделиться ссылкой" onPress={() => Share.share({ message: `Ищу квартиры в Кирпичах — присоединяйся и получи ${r.reward_referee} кирпичей: ${r.link}` })} />}>
      <View style={{ backgroundColor: colors.emberTint, borderRadius: 20, padding: 20, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <T v="title">+{r.reward_referrer} кирпичей за каждого друга</T>
        </View>
        <Art name="woman" size={96} style={{ marginRight: -8 }} />
      </View>
      <T v="bodySm" color={colors.muted} style={{ marginTop: 12 }}>Друг получит {r.reward_referee} кирпичей после регистрации по вашей ссылке и заполнения профиля.</T>
      <Pressable onPress={async () => { await Clipboard.setStringAsync(r.code); toast('Код скопирован'); }} style={({ pressed }) => ({ marginTop: 16, backgroundColor: colors.paper, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.ember, padding: 18, flexDirection: 'row', alignItems: 'center', opacity: pressed ? 0.7 : 1 })}>
        <View style={{ flex: 1 }}>
          <T v="caption" color={colors.muted}>Ваш код · нажмите, чтобы скопировать</T>
          <T v="display" style={{ letterSpacing: 2 }}>{r.code}</T>
        </View>
        <Copy color={colors.ember} size={22} />
      </Pressable>
      <BlockTitle title="Статистика" />
      <Panel style={{ paddingHorizontal: 14, paddingVertical: 2 }}>
        <KV label="Приглашено" value={r.invited} />
        <KV label="Награды получены" value={r.rewarded} />
        <KV label="Заработано" value={`${r.earned} кирпичей`} />
      </Panel>
      {r.items.length ? (
        <>
          <BlockTitle title="Друзья" />
          <Panel style={{ paddingHorizontal: 14, paddingVertical: 2 }}>
            {r.items.map((i: any, k: number) => <KV key={k} label={`${i.name} · ${date(i.created_at)}`} value={ST[i.status]} />)}
          </Panel>
        </>
      ) : null}
    </Screen>
  );
}
