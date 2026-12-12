import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ArrowRight, Receipt } from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';

import { get } from '@/api/client';
import { EmptyState, Header, Loader, Screen, T, Tag, tabular } from '@/components/ui';
import { dmy, money } from '@/lib/format';
import { colors, radius } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

const ST: Record<string, [string, any]> = { PAID: ['Оплачено', 'success'], PENDING: ['Ожидает оплаты', 'warning'], FAILED: ['Не прошла', 'danger'], EXPIRED: ['Истёк', 'neutral'], REFUNDED: ['Возврат', 'neutral'] };

/** P-04: мои покупки и чеки. Отчёты аналитики открываются отсюда. */
export default function Purchases() {
  const router = useRouter();
  const q = useQuery({ queryKey: ['purchases'], queryFn: () => get('/me/purchases/', undefined, { b2c: true }) });
  return (
    <Screen header={<Header title="Мои покупки" />} refreshing={q.isRefetching} onRefresh={q.refetch}>
      {q.isLoading ? <Loader /> : !(q.data || []).length ? <EmptyState icon={<Receipt color={colors.steel} size={48} strokeWidth={1.5} />} title="Покупок пока нет" /> :
        q.data.map((o: any) => {
          const report = o.product === 'analytics_report' && o.status === 'PAID' && !o.entitlement?.revoked;
          return (
            <Pressable key={o.id} disabled={!report} onPress={() => router.push(`/listing/${o.target_id}/report`)} style={{ borderWidth: 1, borderColor: colors.mist, borderRadius: radius.card, padding: 16, marginBottom: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <T v="subheading" weight={600} style={{ flex: 1 }}>{o.title}</T>
                <T v="subheading" style={tabular}>{money(o.amount, o.currency)}</T>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 8 }}>
                <Tag label={ST[o.status]?.[0] || o.status} tone={ST[o.status]?.[1]} />
                <T v="caption">№ {String(o.id).slice(0, 8)} · {dmy(o.paid_at || o.created_at)}</T>
              </View>
              {o.entitlement?.valid_until ? <T v="caption" style={{ marginTop: 6 }}>Доступ до {dmy(o.entitlement.valid_until)}</T> : null}
              {report ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 }}>
                <T v="bodySm" weight={500} color={colors.ink}>Открыть отчёт</T><ArrowRight size={15} color={colors.ink} />
              </View> : null}
            </Pressable>
          );
        })}
    </Screen>
  );
}
