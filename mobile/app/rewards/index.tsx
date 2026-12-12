import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { get } from '@/api/client';
import { Art, ArtEmpty, ArtName, ArtTile, BlockTitle, Chip, NavRow, Panel } from '@/components/MockKit';
import { Header, Loader, Screen, T, tabular } from '@/components/ui';
import { num, plural } from '@/lib/format';
import { colors } from '@/theme/tokens';

const QUEST_ART: ArtName[] = ['house', 'studio', 'terrace', 'villa', 'cottage'];

/** BON-01: кошелёк «кирпичей». */
export default function Wallet() {
  const router = useRouter();
  const b = useQuery({ queryKey: ['balance'], queryFn: () => get('/rewards/balance/', undefined, { b2c: true }) });
  const quests = useQuery({ queryKey: ['quests'], queryFn: () => get('/rewards/quests/', undefined, { b2c: true }) });
  if (b.isLoading) return <Loader />;
  if (!b.data) {
    return (
      <Screen header={<Header title="Кирпичи" />}>
        <ArtEmpty art="bricks" title="Не удалось загрузить баланс" text={b.error?.message || 'Войдите в аккаунт и попробуйте ещё раз'} action="Повторить" onAction={() => b.refetch()} />
      </Screen>
    );
  }
  const available = (quests.data || []).filter((q: any) => !['DONE', 'ON_REVIEW'].includes(q.status));
  return (
    <Screen header={<Header title="Кирпичи" />} contentStyle={{ paddingHorizontal: 20 }} refreshing={b.isRefetching} onRefresh={() => { b.refetch(); quests.refetch(); }}>
      <View style={st.hero}>
        <View style={{ flex: 1 }}>
          <T v="caption" color={colors.muted}>Ваш баланс</T>
          <T v="display" color={colors.ink} style={[tabular, { fontSize: 44, lineHeight: 52, marginTop: 2 }]}>{num(b.data.balance)}</T>
          <T v="bodySm" color={colors.muted}>{plural(b.data.balance, ['кирпич', 'кирпича', 'кирпичей'])}</T>
        </View>
        <Art name="bricks" size={120} style={{ marginRight: -10, marginTop: -6 }} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
        <Panel style={st.stat}>
          <T v="caption" color={colors.muted}>Заработано</T>
          <T v="heading" style={tabular} color={colors.success}>+{num(b.data.earned)}</T>
        </Panel>
        <Panel style={st.stat}>
          <T v="caption" color={colors.muted}>Потрачено</T>
          <T v="heading" style={tabular}>{b.data.spent ? `−${num(b.data.spent)}` : "0"}</T>
        </Panel>
      </View>
      {b.data.rules ? <T v="caption" color={colors.muted} style={{ marginTop: 10 }}>{b.data.rules}</T> : null}

      <BlockTitle title="Что можно сделать" />
      <View style={{ gap: 8 }}>
        <NavRow art="bricks" title="Пополнить кошелёк" detail="1 сом = 1 кирпич" onPress={() => router.push('/rewards/topup')} />
        <NavRow art="plans" title="Задания" detail={available.length ? `Доступно: ${available.length}` : 'Новые задания скоро появятся'} badge={available.length || undefined} onPress={() => router.push('/rewards/quests')} />
        <NavRow art="villa" title="Потратить" detail="Поднятие, продвижение, аналитика, слоты" onPress={() => router.push('/rewards/shop')} />
        <NavRow art="woman" title="Пригласить друга" detail="+200 кирпичей за друга" onPress={() => router.push('/rewards/referral')} />
        <NavRow art="folders" title="История операций" detail="Все начисления и списания" onPress={() => router.push('/rewards/history')} />
      </View>

      {available.length ? (
        <>
          <BlockTitle title="Быстрые задания" action="Все" onAction={() => router.push('/rewards/quests')} />
          <View style={{ gap: 8 }}>
            {available.slice(0, 3).map((q: any, i: number) => (
              <Panel key={q.id} onPress={() => router.push(`/rewards/quest/${q.id}`)} style={st.quest}>
                <ArtTile name={QUEST_ART[i % QUEST_ART.length]} size={52} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T v="bodySm" weight={600} color={colors.ink} numberOfLines={2}>{q.title}</T>
                  <View style={st.track}><View style={[st.fill, { width: `${Math.min(100, q.target ? (q.progress / q.target) * 100 : 0)}%` }]} /></View>
                  <T v="caption" color={colors.muted}>{q.progress} из {q.target}</T>
                </View>
                <Chip label={`+${q.reward}`} t="accent" />
              </Panel>
            ))}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.emberTint, borderRadius: 20, padding: 20, overflow: 'hidden' },
  stat: { flex: 1, padding: 14 },
  quest: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingRight: 14 },
  track: { height: 5, borderRadius: 3, backgroundColor: colors.warmTile, overflow: 'hidden', marginTop: 6, marginBottom: 4 },
  fill: { height: 5, borderRadius: 3, backgroundColor: colors.ember },
});
