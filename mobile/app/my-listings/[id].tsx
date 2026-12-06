import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Alert, View } from 'react-native';

import { SaleSourceOptions, SaleSource } from '@/components/SaleSourceOptions';
import { del, get, idem, post } from '@/api/client';
import { StatsBlock } from '@/components/StatsBlock';
import { Button, Header, KV, Loader, Screen, Sheet, StatusBadge, T, tabular, toast } from '@/components/ui';
import { money } from '@/lib/format';
import { usePay } from '@/lib/pay';
import { colors, radius } from '@/theme/tokens';

/** SELL-05: управление объявлением — статистика, пауза, продано, продвижение (кирпичи/деньги). */
export default function ManageListing() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { pay } = usePay();
  const p = useQuery({ queryKey: ['property', id], queryFn: () => get(`/properties/${id}/`, undefined, { b2c: true }) });
  const lst = p.data?.listing;
  const stats = useQuery({ queryKey: ['stats', lst?.id], queryFn: () => get(`/listings/${lst.id}/stats/`, { period: 7 }, { b2c: true }), enabled: lst?.status === 'PUBLISHED' });
  const items = useQuery({ queryKey: ['reward-items'], queryFn: () => get('/rewards/items/', undefined, { b2c: true }) });
  const products = useQuery({ queryKey: ['products'], queryFn: () => get('/billing/products/') });
  const [promo, setPromo] = useState(false);
  const [closing, setClosing] = useState(false);
  if (p.isLoading) return <Loader />;
  const d = p.data;
  const cover = d.media.find((m: any) => m.is_cover) || d.media[0];

  const act = async (action: string, confirm?: string, body?: SaleSource) => {
    const run = async () => {
      try {
        await post(`/listings/${lst.id}/${action}/`, body ?? {}, { b2c: true });
        setClosing(false);
        qc.invalidateQueries({ queryKey: ['property', id] });
        qc.invalidateQueries({ queryKey: ['my-properties'] });
        toast({ pause: 'Объявление снято с показа', resume: 'Отправлено на проверку', 'mark-sold': 'Отмечено как проданное', archive: 'Перенесено в архив' }[action] || 'Готово');
      } catch (e: any) { toast(e.message); }
    };
    if (confirm) Alert.alert(confirm, undefined, [{ text: 'Отмена', style: 'cancel' }, { text: 'Да', onPress: run }]);
    else await run();
  };
  const remove = () => Alert.alert('Удалить объявление?', 'Оно исчезнет из каталога и списка объектов.', [
    { text: 'Отмена', style: 'cancel' },
    { text: 'Удалить', style: 'destructive', onPress: async () => {
      try {
        await del(`/properties/${id}/`, undefined, { b2c: true });
        router.replace('/my-listings');
        void qc.invalidateQueries();
        toast('Объявление удалено');
      } catch (e: any) { toast(e.message); }
    } },
  ]);
  const redeem = async (code: string) => {
    try {
      await post('/rewards/redeem/', { item: code, target_id: lst.id }, { headers: { 'Idempotency-Key': idem() }, b2c: true });
      setPromo(false);
      toast('Готово! Объявление продвигается');
      qc.invalidateQueries();
    } catch (e: any) { toast(e.message); }
  };
  const bonusItems = (items.data || []).filter((i: any) => ['raise', 'highlight'].includes(i.kind));
  const moneyItems = (products.data || []).filter((x: any) => x.code.startsWith('promo_'));

  return (
    <Screen header={<Header title="Объявление" />} footer={lst?.status === 'PUBLISHED' ? <Button title="Продвинуть" onPress={() => setPromo(true)} /> : lst?.status === 'REJECTED' || lst?.status === 'DRAFT' ? <Button title="Исправить и отправить" onPress={() => router.push({ pathname: '/sell/[id]', params: { id } })} /> : undefined}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Image source={{ uri: cover?.url }} style={{ width: 96, height: 96, borderRadius: radius.card, backgroundColor: colors.fog }} />
        <View style={{ flex: 1 }}>
          {lst ? <StatusBadge status={lst.status} /> : null}
          <T v="heading" style={[tabular, { marginTop: 6 }]}>{money(d.price, d.currency)}</T>
          <T v="bodySm" numberOfLines={2}>{d.title || d.category_name} · {d.address}</T>
        </View>
      </View>
      {lst?.status === 'REJECTED' ? (
        <View style={{ backgroundColor: colors.dangerTint, borderRadius: radius.card, padding: 12, marginTop: 16 }}>
          <T v="bodySm" weight={600} color={colors.danger}>Отклонено: {lst.rejection_reason}</T>
          {lst.rejection_comment ? <T v="bodySm" color={colors.danger}>{lst.rejection_comment}</T> : null}
        </View>
      ) : null}
      {lst?.status === 'PENDING' ? <T v="bodySm" style={{ marginTop: 16 }}>Объявление на модерации. Мы пришлём уведомление о результате.</T> : null}
      {lst?.promoted_until && new Date(lst.promoted_until) > new Date() ? <T v="bodySm" color={colors.success} style={{ marginTop: 12 }}>Продвигается до {new Date(lst.promoted_until).toLocaleDateString('ru')}</T> : null}

      {stats.data ? <StatsBlock data={stats.data} /> : null}

      <View style={{ marginTop: 24 }}>
        {lst?.closing_source?.label ? <KV label="Источник сделки" value={lst.closing_source.label} /> : null}
        <KV label="Опубликовано" value={lst?.published_at ? new Date(lst.published_at).toLocaleDateString('ru') : '—'} />
        <KV label="Действует до" value={lst?.expires_at ? new Date(lst.expires_at).toLocaleDateString('ru') : '—'} />
      </View>

      <View style={{ gap: 12, marginTop: 24 }}>
        {lst?.status === 'PUBLISHED' ? <Button title="Открыть как покупатель" variant="secondary" onPress={() => router.push(`/listing/${lst.id}`)} /> : null}
        <Button title="Удалить объявление" variant="destructive" onPress={remove} />
        <Button title="Редактировать" variant="secondary" onPress={() => router.push({ pathname: '/sell/[id]', params: { id } })} />
        {lst?.status === 'PUBLISHED' ? <Button title="Снять с показа" variant="secondary" onPress={() => act('pause')} /> : null}
        {lst?.status === 'PAUSED' ? <Button title="Вернуть в каталог" variant="secondary" onPress={() => act('resume')} /> : null}
        {lst && ['PUBLISHED', 'PAUSED'].includes(lst.status) ? <Button title={d.deal_type === 'RENT' ? 'Сдано' : 'Продано'} variant="secondary" onPress={() => setClosing(true)} /> : null}
        {lst && lst.status !== 'ARCHIVED' ? <Button title="В архив" variant="destructive" onPress={() => act('archive', 'Перенести в архив? Объявление исчезнет из каталога.')} /> : null}
      </View>

      {closing && lst ? <SaleSourceOptions listingId={lst.id} onClose={() => setClosing(false)}
        onSave={(source) => act('mark-sold', undefined, source)} /> : null}
      <Sheet visible={promo} onClose={() => setPromo(false)} title="Продвижение">
        <T v="bodySm" weight={600} color={colors.ink} style={{ marginBottom: 8 }}>За кирпичи</T>
        {bonusItems.map((i: any) => <Button key={i.code} title={`${i.title} · ${i.cost} кирпичей`} variant="secondary" style={{ marginBottom: 8 }} onPress={() => redeem(i.code)} />)}
        <T v="bodySm" weight={600} color={colors.ink} style={{ marginTop: 12, marginBottom: 8 }}>Деньгами</T>
        {moneyItems.map((x: any) => <Button key={x.code} title={`${x.name} · ${money(x.price, 'KGS')}`} variant="secondary" style={{ marginBottom: 8 }} onPress={() => { setPromo(false); pay({ product: x.code, target_id: lst.id }, `/my-listings/${id}`); }} />)}
      </Sheet>
    </Screen>
  );
}
