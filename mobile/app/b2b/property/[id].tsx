import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Megaphone, Pencil, Upload } from 'lucide-react-native';
import React, { useState } from 'react';
import { Alert, Dimensions, FlatList, StyleSheet, View } from 'react-native';

import { del, get, idem, post } from '@/api/client';
import { useChatUnread } from '@/components/ChatNotifications';
import { CoauthorSheet } from '@/components/CoauthorSheet';
import { SaleSourceOptions, SaleSource } from '@/components/SaleSourceOptions';
import { StatsBlock } from '@/components/StatsBlock';
import { ArtEmpty, ArtName, ArtTile, BlockTitle, Chip as Pill, CircleButton, NavRow, Panel, Tone } from '@/components/MockKit';
import { Avatar, Button, Header, KV, Loader, Screen, Sheet, T, tabular, toast } from '@/components/ui';
import { ago, LISTING_STATUS, money, STAGES } from '@/lib/format';
import { usePay } from '@/lib/pay';
import { colors } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

const W = Dimensions.get('window').width;

/** R-05: карточка объекта в кабинете (+ R-06 статистика, R-14 продвижение). */
export default function CrmProperty() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { pay } = usePay();
  const unreadMessages = useChatUnread().data?.count ?? 0;
  const p = useQuery({ queryKey: ['crm-property', id], queryFn: () => get(`/properties/${id}/`) });
  const lst = p.data?.listing;
  const stats = useQuery({ queryKey: ['stats', lst?.id], queryFn: () => get(`/listings/${lst.id}/stats/`, { period: 7 }), enabled: !!lst && lst.status === 'PUBLISHED' });
  const leads = useQuery({ queryKey: ['leads', 'property', id], queryFn: () => get('/crm/leads/', { property: id }) });
  const products = useQuery({ queryKey: ['products'], queryFn: () => get('/billing/products/') });
  const items = useQuery({ queryKey: ['reward-items'], queryFn: () => get('/rewards/items/') });
  const [promo, setPromo] = useState(false);
  const [coauthors, setCoauthors] = useState(false);
  const [closing, setClosing] = useState(false);
  const wonLeads = useQuery({
    queryKey: ['won-leads', id],
    queryFn: () => get('/crm/leads/', { property: id, stage: 'WON' }),
    enabled: closing,
  });
  if (p.isLoading) return <View style={{ flex: 1, backgroundColor: colors.canvas }}><Loader /></View>;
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
  const closeListing = async (data: SaleSource) => {
    await post(`/listings/${lst.id}/mark-sold/`, data);
    setClosing(false);
    await qc.invalidateQueries({ queryKey: ['crm-property', id] });
  };
  const remove = () => Alert.alert('Удалить объявление?', 'Оно исчезнет из каталога и списка объектов.', [
    { text: 'Отмена', style: 'cancel' },
    { text: 'Удалить', style: 'destructive', onPress: async () => {
      try {
        await del(`/properties/${id}/`);
        router.replace('/cabinet/objects');
        void qc.invalidateQueries();
        toast('Объявление удалено');
      } catch (e: any) { toast(e.message); }
    } },
  ]);
  const redeem = async (code: string) => {
    try {
      await post('/rewards/redeem/', { item: code, target_id: lst.id }, { headers: { 'Idempotency-Key': idem() } });
      setPromo(false);
      toast('Объявление продвигается');
      qc.invalidateQueries();
    } catch (e: any) { toast(e.message); }
  };

  const statusTone: Record<string, Tone> = { warning: 'accent', success: 'green', danger: 'red', neutral: 'muted' };
  const st0 = lst ? LISTING_STATUS[lst.status] : null;
  const actions: { art: ArtName; title: string; detail?: string; badge?: number; onPress: () => void }[] = [
    ...(lst?.status === 'PUBLISHED' ? [{ art: 'house' as ArtName, title: 'Посмотреть в каталоге', detail: 'Как видят покупатели', onPress: () => router.push(`/listing/${lst.id}`) }] : []),
    ...(lst?.can_edit_coauthors ? [{ art: 'man' as ArtName, title: 'Соавторы объявления', detail: 'Коллеги и партнёры по сделке', onPress: () => setCoauthors(true) }] : []),
    { art: 'house', title: 'Удалить объявление', onPress: remove },
    { art: 'folders', title: 'Сообщения', detail: 'Переписка по объекту', badge: unreadMessages, onPress: () => router.push('/messages') },
    { art: 'plans', title: 'PDF-презентация', detail: 'Красивая подборка для клиента', onPress: () => router.push(`/b2b/pdf/${id}`) },
    { art: 'studio', title: 'Загрузить Reels', detail: 'Короткое видео-обзор', onPress: () => router.push({ pathname: '/b2b/reels', params: { listing: lst?.id } }) },
  ];

  return (
    <Screen
      header={<Header title="Объект" right={<CircleButton icon={Pencil} label="Редактировать" onPress={() => router.push({ pathname: '/b2b/property/form', params: { id } })} />} />}
      contentStyle={{ paddingHorizontal: 20 }}
      footer={!lst || ['DRAFT', 'REJECTED'].includes(lst.status) ? <Button title="Опубликовать в каталог" icon={<Upload color={colors.paper} size={20} />} onPress={() => router.push(`/b2b/publish/${id}`)} /> :
        lst.status === 'PUBLISHED' ? <Button title="Продвинуть" icon={<Megaphone color={colors.paper} size={20} />} onPress={() => setPromo(true)} /> : undefined}
    >
      {media.length ? (
        <FlatList
          data={media}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyExtractor={(m: any) => m.id}
          contentContainerStyle={{ gap: 10 }}
          style={{ marginHorizontal: -20 }}
          ListHeaderComponent={<View style={{ width: 10 }} />}
          ListFooterComponent={<View style={{ width: 10 }} />}
          renderItem={({ item }) => <Image source={{ uri: item.kind === 'video' ? item.poster_url : item.url }} style={sx.photo} contentFit="cover" />}
        />
      ) : (
        <Panel onPress={() => router.push({ pathname: '/b2b/property/form', params: { id } })} style={sx.noPhoto}>
          <ArtTile name="studio" size={64} />
          <View style={{ flex: 1 }}>
            <T v="body" weight={600} color={colors.ink}>Добавьте фото</T>
            <T v="caption" color={colors.muted}>С фотографиями объявление смотрят в 5 раз чаще</T>
          </View>
        </Panel>
      )}

      <Panel style={{ padding: 16, marginTop: 14 }}>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          {st0 ? <Pill label={st0.label} t={statusTone[st0.tone]} /> : <Pill label="Не опубликован" />}
          {d.exclusive ? <Pill label="Эксклюзив" t="accent" /> : null}
        </View>
        <T v="display" style={[tabular, { marginTop: 10 }]}>{d.price ? money(d.price, d.currency) : 'Без цены'}</T>
        <T v="body" weight={600} color={colors.ink}>{d.title || d.category_name}</T>
        <T v="bodySm" color={colors.muted}>{[d.district_name ? `${d.district_name} р-н` : null, d.address].filter(Boolean).join(', ')}</T>
        <View style={{ marginTop: 14 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
            <T v="caption" color={colors.muted}>Заполненность карточки</T>
            <T v="caption" weight={600} color={colors.ink}>{d.completeness_pct}%</T>
          </View>
          <View style={sx.track}><View style={[sx.fill, { width: `${Math.min(100, d.completeness_pct || 0)}%` }]} /></View>
        </View>
      </Panel>

      {lst?.status === 'REJECTED' ? (
        <Panel style={sx.rejected}>
          <ArtTile name="chalet" size={48} style={{ backgroundColor: colors.paper }} />
          <View style={{ flex: 1 }}>
            <T v="bodySm" weight={600} color={colors.danger}>Отклонено: {lst.rejection_reason}</T>
            {lst.rejection_comment ? <T v="caption" color={colors.danger}>{lst.rejection_comment}</T> : null}
          </View>
        </Panel>
      ) : null}

      {stats.data ? <StatsBlock data={stats.data} /> : null}

      <BlockTitle title="Действия" />
      <View style={{ gap: 8 }}>
        {actions.map((a) => <NavRow key={a.title} art={a.art} title={a.title} detail={a.detail} badge={a.badge || undefined} onPress={a.onPress} />)}
      </View>
      {lst && ['PUBLISHED', 'PAUSED'].includes(lst.status) ? (
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          {lst.status === 'PUBLISHED' ? <Button title="Снять" variant="secondary" small style={{ flex: 1 }} onPress={() => act('pause')} /> : null}
          {lst.status === 'PAUSED' ? <Button title="Вернуть в каталог" variant="secondary" small style={{ flex: 1 }} onPress={() => act('resume')} /> : null}
          <Button title={d.deal_type === 'RENT' ? 'Сдан' : 'Продан'} variant="secondary" small style={{ flex: 1 }} onPress={() => setClosing(true)} />
        </View>
      ) : null}

      <BlockTitle title="Внутреннее" caption="Видно только вам и команде" />
      <Panel style={{ paddingHorizontal: 14, paddingVertical: 2 }}>
        <KV label="Собственник" value={d.owner_name || '—'} />
        <KV label="Телефон собственника" value={d.owner_phone || '—'} />
        <KV label="Комиссия" value={d.commission || '—'} />
        <KV label="Источник" value={d.source || '—'} />
        {lst?.closing_source?.label ? <KV label="Источник сделки" value={lst.closing_source.label} /> : null}
        <KV label="Ответственный" value={d.responsible_name || '—'} />
        {d.internal_notes ? <T v="bodySm" color={colors.muted} style={{ paddingVertical: 12 }}>{d.internal_notes}</T> : null}
      </Panel>

      <BlockTitle title={`Лиды по объекту · ${leads.data?.results.length ?? 0}`} />
      {(leads.data?.results || []).length ? (
        <Panel style={{ paddingHorizontal: 14, paddingVertical: 2 }}>
          {(leads.data?.results || []).map((l: any, i: number) => (
            <Pressable key={l.id} onPress={() => router.push(`/b2b/lead/${l.id}`)} style={({ pressed }) => [sx.lead, i > 0 && sx.divided, pressed && { opacity: 0.6 }]}>
              <Avatar name={l.contact.name} size={36} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T v="bodySm" weight={600} color={colors.ink} numberOfLines={1}>{l.contact.name}</T>
                <T v="caption" color={colors.muted} numberOfLines={1}>{l.source_label} · {ago(l.created_at)}</T>
              </View>
              <Pill label={STAGES[l.stage]} t={l.stage === 'WON' ? 'green' : l.stage === 'LOST' ? 'red' : 'accent'} />
            </Pressable>
          ))}
        </Panel>
      ) : <ArtEmpty art="woman" title="Пока без лидов" text="Заявки покупателей по объекту появятся здесь" />}

      {d.history?.length ? (
        <>
          <BlockTitle title="История изменений" />
          <Panel style={{ paddingHorizontal: 14, paddingVertical: 2 }}>
            {d.history.slice(0, 10).map((h: any, i: number) => <KV key={i} label={`${h.field} · ${ago(h.at)}`} value={`${h.old ?? '—'} → ${h.new ?? '—'}`.slice(0, 40)} />)}
          </Panel>
        </>
      ) : null}

      {coauthors && lst ? <CoauthorSheet listingId={lst.id} onClose={() => { setCoauthors(false); void qc.invalidateQueries({ queryKey: ['listing', lst.id] }); }} /> : null}
      {closing && lst ? <SaleSourceOptions listingId={lst.id} onClose={() => setClosing(false)} onSave={closeListing}
        leads={(wonLeads.data?.results || []).map((lead: any) => ({ id: lead.id, name: lead.contact.name, source: lead.source_label }))}
        loadingLeads={wonLeads.isLoading} retryLeads={wonLeads.error ? () => { void wonLeads.refetch(); } : undefined} /> : null}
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

const sx = StyleSheet.create({
  photo: { width: W * 0.66, height: W * 0.48, borderRadius: 16, backgroundColor: colors.warmTile },
  noPhoto: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.line, backgroundColor: 'transparent', shadowOpacity: 0, elevation: 0 },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.warmTile, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.ember },
  rejected: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, marginTop: 12, backgroundColor: colors.dangerTint, shadowOpacity: 0, elevation: 0 },
  lead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  divided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
});
