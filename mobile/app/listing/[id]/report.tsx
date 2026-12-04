import { useQuery } from '@tanstack/react-query';
import * as FileSystem from 'expo-file-system/legacy';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import React, { useState } from 'react';
import { View } from 'react-native';

import { API_URL, get } from '@/api/client';
import { Button, ErrorState, Header, KV, Loader, Screen, T, Tag, tabular, toast } from '@/components/ui';
import { date, money, num } from '@/lib/format';
import { useSession } from '@/stores/session';
import { colors, radius } from '@/theme/tokens';

/** C-16: отчёт аналитики (проверка Entitlement на backend) + PDF. */
export default function Report() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ['report', id], queryFn: () => get(`/analytics/reports/${id}/`, undefined, { b2c: true }) });
  if (q.isLoading) return <Loader />;
  if (q.error) return <Screen header={<Header title="Отчёт" />}><ErrorState error={q.error} onRetry={q.refetch} /></Screen>;
  const d = q.data;
  const tone = d.verdict === 'выше рынка' ? 'danger' : d.verdict === 'ниже рынка' ? 'success' : 'neutral';

  const pdf = async () => {
    setBusy(true);
    try {
      const target = `${FileSystem.cacheDirectory}kirpichi-analytics-${String(id).slice(0, 8)}.pdf`;
      const r = await FileSystem.downloadAsync(`${API_URL}/api/v1/analytics/reports/${id}/pdf/`, target, {
        headers: { Authorization: `Bearer ${useSession.getState().access}` },
      });
      if (r.status !== 200) throw new Error('Не удалось сформировать PDF');
      await Sharing.shareAsync(r.uri, { mimeType: 'application/pdf' });
    } catch (e: any) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen header={<Header title="Аналитика объекта" />} footer={
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Button title="Открыть объект" variant="secondary" style={{ flex: 1 }} onPress={() => router.push(`/listing/${id}`)} />
        <Button title="Скачать PDF" style={{ flex: 1 }} loading={busy} onPress={pdf} />
      </View>
    }>
      <T v="heading">{d.title}</T>
      <T v="bodySm">{d.address}</T>
      <View style={{ backgroundColor: colors.fog, borderRadius: radius.card, padding: 16, marginTop: 20 }}>
        <T v="caption">Цена относительно района</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
          <T v="display" style={tabular}>{d.diff_pct === null ? '—' : `${d.diff_pct > 0 ? '+' : ''}${d.diff_pct}%`}</T>
          <View style={{ marginLeft: 12 }}><Tag label={d.verdict} tone={tone as any} /></View>
        </View>
        <T v="bodySm" style={{ marginTop: 8 }}>{num(d.price_m2_usd)} $/м² против {num(d.district_avg_price_m2_usd)} $/м² в среднем по {d.comparables} аналогам</T>
      </View>
      <View style={{ marginTop: 16 }}>
        <KV label="Средняя цена похожих" value={d.district_avg_price_usd ? money(d.district_avg_price_usd) : '—'} />
        <KV label="Ожидаемый срок продажи" value={`${d.expected_exposure_days} дней`} />
        <KV label="Спрос в районе (просмотры, 30 дн.)" value={num(d.district_demand_views_30d)} />
        <KV label="Просмотры объекта" value={num(d.listing_views)} />
      </View>
      <T v="heading" style={{ marginTop: 24 }}>Динамика цены</T>
      {d.price_history.length ? d.price_history.map((h: any, i: number) => (
        <KV key={i} label={date(h.date, true)} value={`${money(h.old)} → ${money(h.new)}`} />
      )) : <T v="bodySm" style={{ marginTop: 8 }}>Цена не менялась с момента публикации</T>}
      <T v="caption" style={{ marginTop: 16 }}>Сформировано {date(d.generated_at, true)}. Оценка носит справочный характер.</T>
    </Screen>
  );
}
