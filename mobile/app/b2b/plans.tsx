import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';

import { get, patch } from '@/api/client';
import { Button, Header, Loader, Screen, Segmented, T, Tag, Toggle, tabular } from '@/components/ui';
import { dmy, money } from '@/lib/format';
import { usePay } from '@/lib/pay';
import { colors, radius } from '@/theme/tokens';

/** R-13: тарифы и подписка. Оплата подтверждается только webhook-ом. */
export default function Plans() {
  const plans = useQuery({ queryKey: ['plans'], queryFn: () => get('/billing/plans/') });
  const sub = useQuery({ queryKey: ['subscription'], queryFn: () => get('/billing/subscription/') });
  const [period, setPeriod] = useState('1');
  const [sel, setSel] = useState<string | null>(null);
  const { pay, loading } = usePay();
  if (plans.isLoading || sub.isLoading) return <Loader />;
  const s = sub.data;
  const chosen = sel || s?.plan || 'PRO';
  const plan = plans.data.find((p: any) => p.code === chosen);
  return (
    <Screen header={<Header title="Тарифы" />} footer={<Button title={`${s?.active && s.plan === chosen ? 'Продлить' : 'Подключить'} за ${money(plan?.prices[period], 'KGS')}`} loading={loading} onPress={() => pay({ plan: chosen, period: Number(period) }, '/b2b/plans', true)} />}>
      {s?.active ? (
        <View style={{ backgroundColor: colors.carbon, borderRadius: 20, padding: 20, marginBottom: 24 }}>
          <T v="caption" color={colors.mist}>Текущий тариф</T>
          <T v="title" color={colors.paper}>{s.plan_name} · до {dmy(s.ends_at)}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12 }}>
            <T v="bodySm" color={colors.mist} style={{ flex: 1 }}>Автопродление</T>
            <Toggle value={s.auto_renew} onChange={async (v) => { await patch('/billing/subscription/', { auto_renew: v }); sub.refetch(); }} />
          </View>
        </View>
      ) : null}
      <Segmented value={period} onChange={setPeriod} options={[{ value: '1', label: '1 мес' }, { value: '3', label: '3 мес' }, { value: '12', label: '12 мес' }]} />
      <View style={{ marginTop: 16, gap: 12 }}>
        {plans.data.map((p: any) => (
          <Pressable key={p.code} onPress={() => setSel(p.code)} style={{ borderWidth: chosen === p.code ? 2 : 1, borderColor: chosen === p.code ? colors.ember : colors.mist, borderRadius: radius.card, padding: 16 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <T v="heading" style={{ flex: 1 }}>{p.name}</T>
              {s?.plan === p.code ? <Tag label="Текущий" tone="success" /> : null}
            </View>
            <T v="title" style={[tabular, { marginTop: 4 }]}>{money(p.prices[period], 'KGS')}</T>
            <View style={{ marginTop: 8, gap: 4 }}>
              {p.features.map((f: string) => (
                <View key={f} style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Check color={colors.success} size={16} />
                  <T v="bodySm" color={colors.ink} style={{ marginLeft: 8 }}>{f}</T>
                </View>
              ))}
            </View>
          </Pressable>
        ))}
      </View>
      <T v="caption" style={{ marginTop: 16 }}>Если подписка истечёт, публикации встанут на паузу, а CRM останется доступной для просмотра.</T>
    </Screen>
  );
}
