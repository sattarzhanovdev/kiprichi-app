import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { FileDown, Megaphone, Pencil, Play, Upload } from 'lucide-react-native';
import React, { useState } from 'react';
import { Alert, Dimensions, FlatList, View } from 'react-native';

import { get, idem, post } from '@/api/client';
import { StatsBlock } from '@/components/StatsBlock';
import { Button, Header, IconButton, KV, ListRow, Loader, Screen, Sheet, StatusBadge, T, Tag, tabular, toast } from '@/components/ui';
import { ago, money, STAGES } from '@/lib/format';
import { usePay } from '@/lib/pay';
import { colors, radius } from '@/theme/tokens';

const W = Dimensions.get('window').width;

/** R-05: карточка объекта в кабинете (+ R-06 статистика, R-14 продвижение). */
export default function CrmProperty() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { pay } = usePay();
  const p = useQuery({ queryKey: ['crm-property', id], queryFn: () => get(`/properties/${id}/`) });
  const lst = p.data?.listing;
  const stats = useQuery({ queryKey: ['stats', lst?.id], queryFn: () => get(`/listings/${lst.id}/stats/`, { period: 7 }), enabled: !!lst && lst.status === 'PUBLISHED' });
  const leads = useQuery({ queryKey: ['leads', 'property', id], queryFn: () => get('/crm/leads/', { property: id }) });
  const products = useQuery({ queryKey: ['products'], queryFn: () => get('/billing/products/') });
  const items = useQuery({ queryKey: ['reward-items'], queryFn: () => get('/rewards/items/') });
  const [promo, setPromo] = useState(false);
  if (p.isLoading) return <Loader />;
  const d = p.data;
  const media = d.media.filter((m: any) => m.kind !== 'document');

  const act = (action: string, title?: string) => {
    const run = async () => {
      try {
        await post(`/listings/${lst.id}/${action}/`, {});
        qc.invalidateQueries();
        toast('Готово');
      } catch (e: any) { toast(e.message); }
    };
    if (title) Alert.alert(title, undefined, [{ text: 'Отмена', style: 'cancel' }, { text: 'Да', onPress: run }]); else run();
  };
  const redeem = async (code: string) => {
    try {
      await post('/rewards/redeem/', { item: code, target_id: lst.id }, { headers: { 'Idempotency-Key': idem() } });
      setPromo(false);
      toast('Объявление продвигается');
      qc.invalidateQueries();
    } catch (e: any) { toast(e.message); }
  };

  return (
    <Screen
      header={<Header title="Объект" right={<IconButton label="Редактировать" onPress={() => router.push({ pathname: '/b2b/property/form', params: { id } })}><Pencil color={colors.ink} size={20} /></IconButton>} />}
      footer={!lst || ['DRAFT', 'REJECTED'].includes(lst.status) ? <Button title="Опубликовать в каталог" icon={<Upload color={colors.paper} size={20} />} onPress={() => router.push(`/b2b/publish/${id}`)} /> :
        lst.status === 'PUBLISHED' ? <Button title="Продвинуть" icon={<Megaphone color={colors.paper} size={20} />} onPress={() => setPromo(true)} /> : undefined}
    >
      <FlatList
        data={media}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={(m: any) => m.id}
        contentContainerStyle={{ gap: 8 }}
        renderItem={({ item }) => <Image source={{ uri: item.kind === 'video' ? item.poster_url : item.url }} style={{ width: W * 0.6, height: W * 0.45, borderRadius: radius.card, backgroundColor: colors.fog }} contentFit="cover" />}
        ListEmptyComponent={<View style={{ width: W - 32, height: 120, borderRadius: radius.card, backgroundColor: colors.fog, alignItems: 'center', justifyContent: 'center' }}><T v="bodySm">Нет фото — добавьте в редактировании</T></View>}
      />
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
        {lst ? <StatusBadge status={lst.status} /> : <Tag label="Не опубликован" />}
        {d.exclusive ? <Tag label="Эксклюзив" tone="ember" /> : null}
        <Tag label={`Заполнено ${d.completeness_pct}%`} />
      </View>
      <T v="display" style={[tabular, { marginTop: 12 }]}>{d.price ? money(d.price, d.currency) : 'Без цены'}</T>
      <T v="body">{d.title || d.category_name}</T>
      <T v="bodySm">{[d.district_name ? `${d.district_name} р-н` : null, d.address].filter(Boolean).join(', ')}</T>

      {lst?.status === 'REJECTED' ? (
        <View style={{ backgroundColor: colors.dangerTint, borderRadius: radius.card, padding: 12, marginTop: 16 }}>
          <T v="bodySm" weight={600} color={colors.danger}>Отклонено: {lst.rejection_reason}</T>
          <T v="bodySm" color={colors.danger}>{lst.rejection_comment}</T>
        </View>
      ) : null}

      {stats.data ? <StatsBlock data={stats.data} /> : null}

      <View style={{ backgroundColor: colors.fog, borderRadius: radius.card, padding: 16, marginTop: 24 }}>
        <T v="heading" style={{ marginBottom: 4 }}>Внутреннее</T>
        <KV label="Собственник" value={d.owner_name || '—'} />
        <KV label="Телефон собственника" value={d.owner_phone || '—'} />
        <KV label="Комиссия" value={d.commission || '—'} />
        <KV label="Источник" value={d.source || '—'} />
        <KV label="Ответственный" value={d.responsible_name || '—'} />
        {d.internal_notes ? <T v="bodySm" style={{ marginTop: 8 }}>{d.internal_notes}</T> : null}
      </View>

      <View style={{ marginTop: 16 }}>
        {lst?.status === 'PUBLISHED' ? <ListRow title="Посмотреть в каталоге" onPress={() => router.push(`/listing/${lst.id}`)} /> : null}
        <ListRow title="PDF-презентация" left={<FileDown color={colors.ink} size={22} strokeWidth={1.5} />} onPress={() => router.push(`/b2b/pdf/${id}`)} />
        <ListRow title="Загрузить Reels" left={<Play color={colors.ink} size={22} strokeWidth={1.5} />} onPress={() => router.push({ pathname: '/b2b/reels', params: { listing: lst?.id } })} />
        {lst?.status === 'PUBLISHED' ? <ListRow title="Снять с публикации" onPress={() => act('pause')} /> : null}
        {lst?.status === 'PAUSED' ? <ListRow title="Вернуть в каталог" onPress={() => act('resume')} /> : null}
        {lst && ['PUBLISHED', 'PAUSED'].includes(lst.status) ? <ListRow title={d.deal_type === 'RENT' ? 'Сдан' : 'Продан'} onPress={() => act('mark-sold', 'Отметить как проданный?')} /> : null}
      </View>

      <T v="heading" style={{ marginTop: 24, marginBottom: 4 }}>Лиды по объекту · {leads.data?.results.length ?? 0}</T>
      {(leads.data?.results || []).map((l: any) => (
        <ListRow key={l.id} title={l.contact.name} subtitle={`${STAGES[l.stage]} · ${l.source_label} · ${ago(l.created_at)}`} onPress={() => router.push(`/b2b/lead/${l.id}`)} />
      ))}

      {d.history?.length ? (
        <>
          <T v="heading" style={{ marginTop: 24, marginBottom: 4 }}>История изменений</T>
          {d.history.slice(0, 10).map((h: any, i: number) => <KV key={i} label={`${h.field} · ${ago(h.at)}`} value={`${h.old ?? '—'} → ${h.new ?? '—'}`.slice(0, 40)} />)}
        </>
      ) : null}

      <Sheet visible={promo} onClose={() => setPromo(false)} title="Продвижение объявления">
        {(products.data || []).filter((x: any) => x.code.startsWith('promo_')).map((x: any) => (
          <Button key={x.code} title={`${x.name} · ${money(x.price, 'KGS')}`} variant="secondary" style={{ marginBottom: 8 }} onPress={() => { setPromo(false); pay({ product: x.code, target_id: lst.id }, `/b2b/property/${id}`); }} />
        ))}
        <T v="bodySm" weight={600} color={colors.ink} style={{ marginVertical: 8 }}>Или за кирпичи</T>
        {(items.data || []).filter((i: any) => ['raise', 'highlight'].includes(i.kind)).map((i: any) => (
          <Button key={i.code} title={`${i.title} · ${i.cost} кирпичей`} variant="secondary" style={{ marginBottom: 8 }} onPress={() => redeem(i.code)} />
        ))}
      </Sheet>
    </Screen>
  );
}
