import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react-native';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { get, patch } from '@/api/client';
import { Art, ArtName, ArtTile, Chip, Panel } from '@/components/MockKit';
import { Button, Header, Loader, Screen, Segmented, T, Toggle, tabular } from '@/components/ui';
import { dmy, money } from '@/lib/format';
import { usePay } from '@/lib/pay';
import { colors } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

const PLAN_ART: ArtName[] = ['house', 'villa', 'manor', 'building'];

/** R-13: тарифы и подписка. Оплата подтверждается только webhook-ом. */
export default function Plans() {
  const plans = useQuery({ queryKey: ['plans'], queryFn: () => get('/billing/plans/') });
  const sub = useQuery({ queryKey: ['subscription'], queryFn: () => get('/billing/subscription/') });
  const [period, setPeriod] = useState('1');
  const [sel, setSel] = useState<string | null>(null);
  const { pay, loading } = usePay();
  if (plans.isLoading || sub.isLoading) return <View style={{ flex: 1, backgroundColor: colors.canvas }}><Loader /></View>;
  const s = sub.data;
  const chosen = sel || s?.plan || 'PRO';
  const plan = plans.data.find((p: any) => p.code === chosen);
  return (
    <Screen header={<Header title="Тарифы" />} contentStyle={{ paddingHorizontal: 20 }}
      footer={<Button title={`${s?.active && s.plan === chosen ? 'Продлить' : 'Подключить'} за ${money(plan?.prices[period], 'KGS')}`} loading={loading}
        onPress={() => pay({ plan: chosen, period: Number(period) }, '/b2b/plans', true)} />}>
      <T v="caption" color={colors.muted}>Публикации и CRM</T>
      <T v="display" style={{ fontSize: 30, lineHeight: 36 }}>Тариф и подписка</T>

      {s?.active ? (
        <Panel style={st.current}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <T v="caption" color={colors.muted}>Текущий тариф</T>
              <T v="heading">{s.plan_name}</T>
              <T v="caption" color={colors.muted}>Действует до {dmy(s.ends_at)}</T>
            </View>
            <Art name="bricks" size={64} style={{ marginVertical: -6 }} />
          </View>
          <View style={st.renew}>
            <T v="bodySm" color={colors.ink} style={{ flex: 1 }}>Автопродление</T>
            <Toggle value={s.auto_renew} onChange={async (v) => { await patch('/billing/subscription/', { auto_renew: v }); sub.refetch(); }} />
          </View>
        </Panel>
      ) : null}

      <View style={{ marginTop: 22 }}>
        <Segmented value={period} onChange={setPeriod} options={[{ value: '1', label: '1 мес' }, { value: '3', label: '3 мес' }, { value: '12', label: '12 мес' }]} />
      </View>
      <View style={{ marginTop: 14, gap: 10 }}>
        {plans.data.map((p: any, i: number) => {
          const on = chosen === p.code;
          return (
            <Pressable key={p.code} onPress={() => setSel(p.code)} accessibilityRole="radio" accessibilityState={{ selected: on }}
              style={({ pressed }) => [st.plan, on && st.planOn, pressed && { opacity: 0.85 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <ArtTile name={PLAN_ART[i % PLAN_ART.length]} size={56} style={{ backgroundColor: on ? colors.paper : colors.canvas, shadowOpacity: 0 }} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <T v="body" weight={600} color={colors.ink}>{p.name}</T>
                    {s?.plan === p.code ? <Chip label="Текущий" t="green" /> : null}
                  </View>
                  <T v="heading" style={tabular}>{money(p.prices[period], 'KGS')}</T>
                </View>
                <View style={[st.radio, on && { borderColor: colors.ember }]}>{on ? <View style={st.dot} /> : null}</View>
              </View>
              <View style={{ marginTop: 10, gap: 6 }}>
                {p.features.map((f: string) => (
                  <View key={f} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={st.tick}><Check color={colors.ember} size={11} strokeWidth={3} /></View>
                    <T v="bodySm" color={colors.ink} style={{ flex: 1 }}>{f}</T>
                  </View>
                ))}
              </View>
            </Pressable>
          );
        })}
      </View>
      <T v="caption" color={colors.muted} style={{ marginTop: 16 }}>Если подписка истечёт, публикации встанут на паузу, а CRM останется доступной для просмотра.</T>
    </Screen>
  );
}

const shadow = { shadowColor: '#5B4A36', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2 };
const st = StyleSheet.create({
  current: { marginTop: 18, padding: 16 },
  renew: { flexDirection: 'row', alignItems: 'center', marginTop: 14, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  plan: { backgroundColor: colors.paper, borderRadius: 16, padding: 12, paddingRight: 14, borderWidth: 1, borderColor: colors.paper, ...shadow },
  planOn: { borderColor: colors.ember, backgroundColor: '#FBF1E8' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.ember },
  tick: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.emberTint, alignItems: 'center', justifyContent: 'center' },
});
