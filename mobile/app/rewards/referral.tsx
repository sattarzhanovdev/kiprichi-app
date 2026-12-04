import { useQuery } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { Copy } from 'lucide-react-native';
import React from 'react';
import { Pressable, Share, View } from 'react-native';

import { get } from '@/api/client';
import { Button, Header, KV, Loader, Screen, T, toast } from '@/components/ui';
import { date } from '@/lib/format';
import { colors, radius } from '@/theme/tokens';

const ST: Record<string, string> = { REGISTERED: 'Зарегистрировался', QUALIFIED: 'Выполнил условие', REWARDED: 'Награда начислена', BLOCKED: 'Отклонено' };

/** BON-06: реферальная программа. */
export default function Referral() {
  const q = useQuery({ queryKey: ['referrals'], queryFn: () => get('/rewards/referrals/', undefined, { b2c: true }) });
  if (q.isLoading) return <Loader />;
  const r = q.data;
  return (
    <Screen header={<Header title="Пригласить друга" />} footer={<Button title="Поделиться ссылкой" onPress={() => Share.share({ message: `Ищу квартиры в Кирпичах — присоединяйся и получи ${r.reward_referee} кирпичей: ${r.link}` })} />}>
      <T v="title">+{r.reward_referrer} кирпичей за каждого друга</T>
      <T v="body" color={colors.graphite} style={{ marginTop: 8 }}>Друг получит {r.reward_referee} кирпичей после регистрации по вашей ссылке и заполнения профиля.</T>
      <Pressable onPress={async () => { await Clipboard.setStringAsync(r.code); toast('Код скопирован'); }} style={{ marginTop: 24, backgroundColor: colors.fog, borderRadius: radius.card, padding: 20, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <T v="caption">Ваш код</T>
          <T v="display" style={{ letterSpacing: 2 }}>{r.code}</T>
        </View>
        <Copy color={colors.ink} size={22} />
      </Pressable>
      <View style={{ marginTop: 16 }}>
        <KV label="Приглашено" value={r.invited} />
        <KV label="Награды получены" value={r.rewarded} />
        <KV label="Заработано" value={`${r.earned} кирпичей`} />
      </View>
      {r.items.length ? <T v="heading" style={{ marginTop: 24 }}>Друзья</T> : null}
      {r.items.map((i: any, k: number) => <KV key={k} label={`${i.name} · ${date(i.created_at)}`} value={ST[i.status]} />)}
    </Screen>
  );
}
