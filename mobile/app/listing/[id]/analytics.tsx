import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChartColumn, Clock, Lock, TrendingUp, Users } from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';

import { get } from '@/api/client';
import { Button, Header, Loader, Screen, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { money } from '@/lib/format';
import { usePay } from '@/lib/pay';
import { useSession } from '@/stores/session';
import { colors, radius } from '@/theme/tokens';

const ICONS = [ChartColumn, Clock, TrendingUp, Users];

/** C-15: превью платной аналитики (200 сом). */
export default function AnalyticsPreview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { requireAuth } = useSession();
  const { pay, loading } = usePay();
  const q = useQuery({ queryKey: ['analytics-preview', id], queryFn: () => get(`/catalog/listings/${id}/analytics-preview/`, undefined, { b2c: true }) });
  React.useEffect(() => track('analytics_preview', id), [id]);
  if (q.isLoading) return <Loader />;
  const d = q.data;
  return (
    <Screen
      header={<Header title="Аналитика объекта" />}
      footer={d?.purchased ? <Button title="Открыть отчёт" onPress={() => router.replace(`/listing/${id}/report`)} /> : (
        <Button title={`Купить за ${money(d?.price, 'KGS')}`} loading={loading} onPress={() => requireAuth(() => pay({ product: 'analytics_report', target_id: id }, `/listing/${id}/report`), 'Войдите, чтобы купить отчёт')} />
      )}
    >
      <T v="title">Стоит ли объект своих денег?</T>
      <T v="body" color={colors.graphite} style={{ marginTop: 8 }}>Сравним цену с {d?.comparables} похожими объектами в районе, оценим срок продажи и спрос.</T>
      <View style={{ marginTop: 24, gap: 12 }}>
        {(d?.sections || []).map((s: string, i: number) => {
          const I = ICONS[i % ICONS.length];
          return (
            <View key={s} style={{ backgroundColor: colors.fog, borderRadius: radius.card, padding: 16, flexDirection: 'row', alignItems: 'center' }}>
              <I color={colors.ink} size={24} strokeWidth={1.5} />
              <View style={{ marginLeft: 12, flex: 1 }}>
                <T v="subheading">{s}</T>
                <View style={{ height: 10, width: '55%', backgroundColor: colors.mist, opacity: 0.4, borderRadius: 5, marginTop: 8 }} />
              </View>
              <Lock color={colors.steel} size={18} />
            </View>
          );
        })}
      </View>
      <T v="caption" style={{ marginTop: 16 }}>Доступ к отчёту и PDF — 30 дней. Отчёт появится в «Мои покупки».</T>
    </Screen>
  );
}
