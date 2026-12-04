import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ClipboardCheck, Gift, History, Users } from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';

import { get } from '@/api/client';
import { BrickIcon } from '@/components/BrickIcon';
import { Header, ListRow, Loader, Screen, T, tabular } from '@/components/ui';
import { num } from '@/lib/format';
import { colors, radius } from '@/theme/tokens';

/** BON-01: кошелёк «кирпичей». */
export default function Wallet() {
  const router = useRouter();
  const b = useQuery({ queryKey: ['balance'], queryFn: () => get('/rewards/balance/', undefined, { b2c: true }) });
  const quests = useQuery({ queryKey: ['quests'], queryFn: () => get('/rewards/quests/', undefined, { b2c: true }) });
  if (b.isLoading) return <Loader />;
  const available = (quests.data || []).filter((q: any) => !['DONE', 'ON_REVIEW'].includes(q.status));
  return (
    <Screen header={<Header title="Кирпичи" />} refreshing={b.isRefetching} onRefresh={() => { b.refetch(); quests.refetch(); }}>
      <View style={{ backgroundColor: colors.abyss, borderRadius: 20, padding: 24 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <BrickIcon color={colors.ember} size={26} />
          <T v="body" color={colors.mist} style={{ marginLeft: 8 }}>Баланс</T>
        </View>
        <T v="display" color={colors.paper} style={[tabular, { fontSize: 48, lineHeight: 56, marginTop: 8 }]}>{num(b.data.balance)}</T>
        <View style={{ flexDirection: 'row', gap: 24, marginTop: 12 }}>
          <T v="bodySm" color={colors.mist}>Заработано {num(b.data.earned)}</T>
          <T v="bodySm" color={colors.mist}>Потрачено {num(b.data.spent)}</T>
        </View>
      </View>
      <T v="caption" style={{ marginTop: 12 }}>{b.data.rules}</T>
      <View style={{ marginTop: 16 }}>
        <ListRow title="Задания" subtitle={`Доступно: ${available.length}`} left={<ClipboardCheck color={colors.ink} size={22} strokeWidth={1.5} />} onPress={() => router.push('/rewards/quests')} />
        <ListRow title="Потратить" subtitle="Поднятие, продвижение, аналитика, слоты" left={<Gift color={colors.ink} size={22} strokeWidth={1.5} />} onPress={() => router.push('/rewards/shop')} />
        <ListRow title="Пригласить друга" subtitle="+200 кирпичей за друга" left={<Users color={colors.ink} size={22} strokeWidth={1.5} />} onPress={() => router.push('/rewards/referral')} />
        <ListRow title="История операций" left={<History color={colors.ink} size={22} strokeWidth={1.5} />} onPress={() => router.push('/rewards/history')} />
      </View>
      {available.slice(0, 3).map((q: any) => (
        <View key={q.id} style={{ backgroundColor: colors.fog, borderRadius: radius.card, padding: 16, marginTop: 12, flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <T v="body" weight={500}>{q.title}</T>
            <T v="caption">{q.progress}/{q.target}</T>
          </View>
          <T v="subheading" weight={600} color={colors.ember}>+{q.reward}</T>
        </View>
      ))}
    </Screen>
  );
}
