import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { BadgeCheck, ChartColumn, ChevronLeft, ChevronRight, Heart, MapPin, MessageSquare, Phone, Play, Share as ShareIcon } from 'lucide-react-native';
import React, { useState } from 'react';
import { Dimensions, FlatList, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { get, post } from '@/api/client';
import { ListingCard } from '@/components/ListingCard';
import { Avatar, Button, Checkbox, Divider, EmptyState, ErrorState, IconButton, Input, KV, Loader, Radio, Sheet, T, Tag, tabular, toast } from '@/components/ui';
import { track } from '@/lib/analytics';
import { date, formatPhone, money, num } from '@/lib/format';
import { useDict, useFavorite } from '@/lib/hooks';
import { ComplaintSheet, ContactSheet } from '@/components/ListingSheets';
import { useSession } from '@/stores/session';
import { colors, radius } from '@/theme/tokens';

const W = Dimensions.get('window').width;
const GH = Math.round(W * 0.85);

/** C-10: карточка объекта — публичный снимок Listing, без внутренних CRM-полей. */
export default function ListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { requireAuth } = useSession();
  const q = useQuery({ queryKey: ['listing', id], queryFn: () => get(`/catalog/listings/${id}/`) });
  const similar = useQuery({ queryKey: ['similar', id], queryFn: () => get(`/catalog/listings/${id}/similar/`), enabled: !!q.data });
  const history = useQuery({ queryKey: ['price-history', id], queryFn: () => get(`/catalog/listings/${id}/price-history/`), enabled: !!q.data });
  const [page, setPage] = useState(0);
  const [descOpen, setDescOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [contact, setContact] = useState<null | 'call' | 'message'>(null);
  const [complaint, setComplaint] = useState(false);
  const l = q.data;
  const fav = useFavorite(id!, !!l?.is_favorite);

  React.useEffect(() => {
    if (l?.id) track('listing_view', l.id);
  }, [l?.id]);

  if (q.isLoading) return <Loader />;
  if (q.error) return <View style={{ flex: 1, paddingTop: insets.top }}><ErrorState error={q.error} onRetry={q.refetch} /><Button title="Назад" variant="ghost" onPress={() => router.back()} /></View>;
  if (l.status === 'inactive') {
    return (
      <View style={{ flex: 1, paddingTop: insets.top + 40, backgroundColor: colors.paper }}>
        <EmptyState title="Объявление больше не актуально" text={l.title} action="Найти похожие" onAction={() => router.replace('/search')} />
      </View>
    );
  }
  const media = l.media.filter((m: any) => m.kind !== 'video');
  const hasVideo = l.media.some((m: any) => m.kind === 'video');
  const planIdx = media.findIndex((m: any) => m.kind === 'plan');
  const priceKgs = l.currency === 'USD' ? `≈ ${num(l.price_kgs)} сом` : null;
  const share = () => Share.share({ message: `${l.title} — ${money(l.price, l.currency)}\nhttps://kirpichi.kg/listing/${l.id}` });
  const openGallery = (index: number) => { track('gallery_open', l.id); router.push({ pathname: '/listing/[id]/gallery', params: { id: l.id, index: String(index) } }); };

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        {/* Галерея */}
        <View style={{ height: GH, backgroundColor: colors.fog }}>
          <FlatList
            data={media}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(m: any) => m.id}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / W))}
            renderItem={({ item, index }) => (
              <Pressable onPress={() => openGallery(index)}>
                <Image source={{ uri: item.url }} style={{ width: W, height: GH, backgroundColor: item.kind === 'plan' ? colors.paper : colors.fog }} contentFit={item.kind === 'plan' ? 'contain' : 'cover'} />
              </Pressable>
            )}
          />
          <View style={[st.topBar, { top: insets.top + 8 }]}>
            <IconButton label="Назад" glass onPress={() => router.back()}><ChevronLeft color={colors.ink} size={26} strokeWidth={1.75} /></IconButton>
            <View style={{ flex: 1 }} />
            <IconButton label="Поделиться" glass onPress={share}><ShareIcon color={colors.ink} size={22} strokeWidth={1.75} /></IconButton>
            <IconButton label="В избранное" glass onPress={fav.toggle} style={{ marginLeft: 12 }}>
              <Heart color={fav.active ? colors.ember : colors.ink} fill={fav.active ? colors.ember : 'transparent'} size={22} strokeWidth={1.75} />
            </IconButton>
          </View>
          <View style={st.galleryBottom}>
            {hasVideo ? <Pressable onPress={() => openGallery(0)} style={st.pill}><Play size={16} color={colors.ink} /><T v="bodySm" weight={600} color={colors.ink} style={{ marginLeft: 6 }}>Видео</T></Pressable> : null}
            {planIdx >= 0 ? <Pressable onPress={() => openGallery(planIdx)} style={st.pill}><T v="bodySm" weight={600} color={colors.ink}>Планировка</T></Pressable> : null}
            <View style={{ flex: 1 }} />
            <View style={[st.pill, { backgroundColor: colors.carbon }]}><T v="bodySm" weight={600} color={colors.paper} style={tabular}>{page + 1} / {media.length}</T></View>
          </View>
        </View>

        <View style={{ padding: 16 }}>
          {/* Цена */}
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: 8 }}>
            <T v="display" style={[tabular, { fontSize: 40, lineHeight: 46, flex: 1 }]}>{money(l.price, l.currency)}</T>
            {l.price_dropped ? <View style={{ marginTop: 8 }}><Tag label="Цена снижена" tone="success" /></View> : null}
          </View>
          <T v="body" color={colors.graphite} style={tabular}>
            {[l.price_m2_usd && l.deal_type === 'SALE' ? `${num(l.price_m2_usd)} $ за м²` : null, l.deal_type === 'RENT' ? 'в месяц' : null, priceKgs].filter(Boolean).join(' · ')}
            {l.bargain ? ' · торг' : ''}
          </T>
          <T v="heading" weight={400} style={{ marginTop: 16, fontSize: 22 }}>{l.title}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
            <MapPin color={colors.graphite} size={18} strokeWidth={1.75} />
            <T v="body" color={colors.graphite} style={{ marginLeft: 6, flex: 1 }}>{[l.district_name ? `${l.district_name} р-н` : null, l.address].filter(Boolean).join(', ')}</T>
          </View>

          {/* Мини-карта: точка объекта (при скрытом адресе — округлённая) */}
          {l.lat && l.lng ? (
            <Pressable onPress={() => Linking.openURL(`https://maps.apple.com/?ll=${l.lat},${l.lng}&q=${encodeURIComponent(l.address || l.title)}`)} style={{ height: 150, borderRadius: radius.card, overflow: 'hidden', marginTop: 16, backgroundColor: colors.fog }} accessibilityLabel="Открыть на карте">
              <MapView pointerEvents="none" style={{ flex: 1 }} scrollEnabled={false} zoomEnabled={false} rotateEnabled={false} pitchEnabled={false}
                initialRegion={{ latitude: l.lat, longitude: l.lng, latitudeDelta: 0.01, longitudeDelta: 0.01 }}>
                <Marker coordinate={{ latitude: l.lat, longitude: l.lng }} pinColor={colors.ember} />
              </MapView>
            </Pressable>
          ) : null}

          {/* Ключевые параметры */}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
            {l.key_params.map((p: any) => (
              <View key={p.label} style={st.param}>
                <T v="heading" style={tabular} numberOfLines={1} adjustsFontSizeToFit>{p.value}</T>
                <T v="bodySm">{p.label}</T>
              </View>
            ))}
          </View>

          {l.complex ? (
            <Pressable onPress={() => router.push(`/complex/${l.complex.id}`)} style={[st.card, { marginTop: 16, flexDirection: 'row', alignItems: 'center' }]}>
              <T v="body" weight={500} style={{ flex: 1 }}>{l.complex.name}</T>
              <ChevronRight color={colors.steel} size={20} />
            </Pressable>
          ) : null}

          {/* Автор */}
          <Pressable
            onPress={() => l.author.pro_id && router.push(`/pro/${l.author.pro_id}`)}
            style={[st.card, { marginTop: 20, flexDirection: 'row', alignItems: 'center', padding: 20 }]}
          >
            <Avatar name={l.author.name} initials={l.author.initials} uri={l.author.photo} size={64} />
            <View style={{ flex: 1, marginLeft: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <T v="heading" numberOfLines={1} style={{ flexShrink: 1 }}>{l.author.name}</T>
                {l.author.verified ? <BadgeCheck color={colors.ember} size={20} style={{ marginLeft: 6 }} /> : null}
              </View>
              <T v="body" color={colors.graphite} numberOfLines={1}>{l.author.subtitle}</T>
              <T v="caption">На Кирпичах с {date(l.author.since, true)}{l.author.rating ? ` · ★ ${l.author.rating} (${l.author.reviews_count})` : ''}</T>
            </View>
            {l.author.pro_id ? <ChevronRight color={colors.steel} size={22} /> : null}
          </Pressable>

          {/* Аналитика объекта — тизер */}
          {!l.is_own ? (
            <Pressable onPress={() => router.push(`/listing/${l.id}/analytics`)} style={[st.card, { marginTop: 16, backgroundColor: colors.fog, borderWidth: 0, padding: 20 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <ChartColumn color={colors.ink} size={24} strokeWidth={1.5} />
                <T v="heading" style={{ marginLeft: 12, flex: 1 }}>Аналитика объекта</T>
                <T v="heading" style={tabular}>{l.has_report ? 'Куплено' : '200 сом'}</T>
              </View>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                {['Цена vs район', 'Срок продажи', 'Динамика'].map((t) => (
                  <View key={t} style={{ flex: 1, backgroundColor: colors.paper, borderRadius: radius.card, padding: 12, minHeight: 84 }}>
                    <T v="bodySm">{t}</T>
                    <View style={{ height: 12, width: '60%', borderRadius: 6, backgroundColor: colors.fog, marginTop: 10 }} />
                  </View>
                ))}
              </View>
              <T v="bodySm" weight={500} color={colors.ink} style={{ marginTop: 12 }}>{l.has_report ? 'Открыть отчёт →' : 'Узнать аналитику →'}</T>
            </Pressable>
          ) : null}

          {/* Описание */}
          {l.description ? (
            <View style={{ marginTop: 28 }}>
              <T v="heading">Описание</T>
              <T v="body" style={{ marginTop: 8 }} numberOfLines={descOpen ? undefined : 5}>{l.description}</T>
              {l.description.length > 220 ? <Button title={descOpen ? 'Свернуть' : 'Читать полностью'} variant="ghost" onPress={() => setDescOpen(!descOpen)} style={{ alignSelf: 'flex-start' }} /> : null}
            </View>
          ) : null}

          {/* Характеристики */}
          <View style={{ marginTop: 24 }}>
            <T v="heading" style={{ marginBottom: 4 }}>Характеристики</T>
            {l.characteristics.map((c: any) => <KV key={c.code} label={c.label} value={c.value} />)}
          </View>

          {/* Динамика цены */}
          {history.data?.length ? (
            <Pressable onPress={() => setHistoryOpen(!historyOpen)} style={{ marginTop: 24 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <T v="heading" style={{ flex: 1 }}>Динамика цены</T>
                <T v="bodySm">{historyOpen ? 'Скрыть' : `${history.data.length} изм.`}</T>
              </View>
              {historyOpen ? history.data.map((h: any, i: number) => (
                <KV key={i} label={date(h.date, true)} value={`${money(h.old_price, h.currency)} → ${money(h.new_price, h.currency)}`} />
              )) : null}
            </Pressable>
          ) : null}

          {/* Похожие */}
          {similar.data?.length ? (
            <View style={{ marginTop: 32 }}>
              <T v="title" style={{ marginBottom: 16 }}>Похожие объекты</T>
              <FlatList
                data={similar.data}
                horizontal
                showsHorizontalScrollIndicator={false}
                keyExtractor={(i: any) => i.id}
                contentContainerStyle={{ gap: 16 }}
                renderItem={({ item }) => <ListingCard item={item} width={W * 0.72} onPress={() => router.push(`/listing/${item.id}`)} />}
              />
            </View>
          ) : null}

          <Divider style={{ marginTop: 32 }} />
          <T v="caption" style={{ marginTop: 16 }}>
            Опубликовано {date(l.published_at, true)} · обновлено {date(l.updated_at, true)} · ID {String(l.id).slice(0, 8)} · {num(l.views_count)} просмотров
          </T>
          <Button title="Пожаловаться" variant="ghost" onPress={() => requireAuth(() => setComplaint(true), 'Войдите, чтобы отправить жалобу')} style={{ alignSelf: 'flex-start' }} />
        </View>
      </ScrollView>

      {/* Липкая панель */}
      <View style={[st.bottom, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        {l.is_own ? (
          <>
            <Button title="Статистика" variant="secondary" style={{ flex: 1 }} onPress={() => router.push(`/my-listings/${l.property_id}`)} />
            <Button title="Редактировать" style={{ flex: 1.3 }} onPress={() => router.push(`/my-listings/${l.property_id}`)} />
          </>
        ) : (
          <>
            <Button title="Написать" variant="secondary" icon={<MessageSquare color={colors.ink} size={22} strokeWidth={1.5} />} style={{ flex: 1 }} onPress={() => requireAuth(() => setContact('message'), 'Войдите, чтобы связаться с автором')} />
            <Button title="Позвонить" icon={<Phone color={colors.paper} size={22} strokeWidth={1.75} />} style={{ flex: 1.3 }} onPress={() => requireAuth(() => setContact('call'), 'Войдите, чтобы увидеть номер')} />
          </>
        )}
      </View>

      <ContactSheet listing={l} mode={contact} onClose={() => setContact(null)} />
      <ComplaintSheet visible={complaint} onClose={() => setComplaint(false)} targetType="listing" targetId={l.id} />
    </View>
  );
}

const st = StyleSheet.create({
  topBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center' },
  galleryBottom: { position: 'absolute', bottom: 16, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.paper, borderRadius: radius.card, height: 36, paddingHorizontal: 12 },
  param: { flex: 1, backgroundColor: colors.fog, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 12 },
  card: { borderWidth: 1, borderColor: colors.mist, borderRadius: 20, padding: 16 },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.paper, borderTopWidth: 1, borderTopColor: colors.fog },
});
