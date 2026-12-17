import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowRight, ArrowUpRight, Star, BadgeCheck, ChartColumn, ChevronLeft, ChevronRight, Bookmark, MapPin, Maximize, MessageSquare, Phone, Play, Share as ShareIcon } from 'lucide-react-native';
import React, { useState } from 'react';
import { Dimensions, FlatList, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Circle, PropertyMap as MapView, PropertyMarker as Marker } from '@/components/PropertyMap';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Conversation } from '@/api/chat';
import { get, post } from '@/api/client';
import { mockLine } from '@/components/MockCriteria';
import { mock, MockButton } from '@/components/Mockup';
import { PurchaseOptions } from '@/components/PurchaseOptions';
import { ListingCard } from '@/components/ListingCard';
import { Avatar, Button, Divider, EmptyState, ErrorState, KV, Loader, T, tabular, toast } from '@/components/ui';
import { track } from '@/lib/analytics';
import { date, money, num, params } from '@/lib/format';
import { useFavorite } from '@/lib/hooks';
import { CommentsBlock } from '@/components/Comments';
import { ComplaintSheet, ContactSheet } from '@/components/ListingSheets';
import { useSession } from '@/stores/session';
import { colors, radius } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

const W = Dimensions.get('window').width;
const GW = W - 48;
const GH = Math.round(GW * 1.19);

/** C-10: карточка объекта — публичный снимок Listing, без внутренних CRM-полей. */
export default function ListingScreen() {
  const { id, reel } = useLocalSearchParams<{ id: string; reel?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { requireAuth } = useSession();
  const q = useQuery({ queryKey: ['listing', id], queryFn: () => get(`/catalog/listings/${id}/`) });
  const similar = useQuery({ queryKey: ['similar', id], queryFn: () => get(`/catalog/listings/${id}/similar/`), enabled: !!q.data });
  const history = useQuery({ queryKey: ['price-history', id], queryFn: () => get(`/catalog/listings/${id}/price-history/`), enabled: !!q.data });
  const [draggingSlider, setDraggingSlider] = useState(false);
  const [page, setPage] = useState(0);
  const [descOpen, setDescOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [contact, setContact] = useState<null | 'call' | 'message'>(null);
  const [openingChat, setOpeningChat] = useState(false);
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
  const videoIndex = l.media.findIndex((m: any) => m.kind === 'video');
  const hasVideo = videoIndex >= 0;
  const openMap = () => router.push({ pathname: '/map', params: { listing: l.id } });
  const planIdx = media.findIndex((m: any) => m.kind === 'plan');
  const priceKgs = l.currency === 'USD' ? `≈ ${num(l.price_kgs)} сом` : null;
  const share = () => Share.share({ message: `${l.title} — ${money(l.price, l.currency)}\nhttps://kirpichi.kg/listing/${l.id}` });
  const openChat = () => requireAuth(async () => {
    setOpeningChat(true);
    try {
      const conversation = await post<Conversation>(`/catalog/listings/${l.id}/chat/`, { reel });
      router.push({ pathname: '/messages/[id]', params: { id: conversation.id } });
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Не удалось открыть чат');
    } finally {
      setOpeningChat(false);
    }
  }, 'Войдите, чтобы написать автору');
  const openGallery = (index: number) => { track('gallery_open', l.id); router.push({ pathname: '/listing/[id]/gallery', params: { id: l.id, index: String(index) } }); };

  return (
    <View style={{ flex: 1, backgroundColor: mock.paper }}>
      <ScrollView scrollEnabled={!draggingSlider} contentContainerStyle={{ paddingBottom: 110 }}>
        <View style={[st.topBar, { marginTop: insets.top + 5 }]}>
          <Pressable accessibilityLabel="Назад" accessibilityRole="button" onPress={() => router.back()} style={st.topIcon}>
            <ChevronLeft size={17} color={mock.muted} />
          </Pressable>
          <View style={{ flex: 1 }} />
          {!l.is_own ? <MockButton title={openingChat ? 'Открываем…' : 'Чат с продавцом'} onPress={openChat} disabled={openingChat} /> : null}
          <Pressable accessibilityLabel="Поделиться объявлением" accessibilityRole="button" onPress={share} style={st.topIcon}>
            <ShareIcon size={16} color={mock.muted} />
          </Pressable>
        </View>
        <View style={st.gallery}>
          <FlatList data={media} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
            initialNumToRender={1} maxToRenderPerBatch={2} windowSize={3}
            keyExtractor={(item: any) => item.id}
            onMomentumScrollEnd={(event) => setPage(Math.round(event.nativeEvent.contentOffset.x / GW))}
            renderItem={({ item }) => (
              <Pressable accessibilityRole="button" accessibilityLabel="Открыть фото"
                onPress={() => openGallery(l.media.findIndex((original: any) => original.id === item.id))}>
                <Image source={item.preview_url || item.url} recyclingKey={item.id} cachePolicy="memory-disk" style={{ width: GW, height: GH, backgroundColor: mock.track }}
                  contentFit={item.kind === 'plan' ? 'contain' : 'cover'} />
              </Pressable>
            )}
            ListEmptyComponent={<View style={{ width: GW, height: GH, justifyContent: 'center', alignItems: 'center' }}><T v="bodySm">Нет фотографий</T></View>} />
          {media.length ? <Pressable accessibilityRole="button" accessibilityLabel="Развернуть фото"
            onPress={() => openGallery(l.media.findIndex((item: any) => item.id === media[page]?.id))} style={st.expand}>
            <Maximize size={23} color={colors.paper} />
          </Pressable> : null}
          {hasVideo ? <Pressable accessibilityRole="button" onPress={() => openGallery(videoIndex)} style={st.reviewPill}>
            <Play size={14} color={colors.paper} /><T v="caption" color={colors.paper}>Посмотреть обзор</T>
          </Pressable> : null}
        </View>
        {media.length > 1 ? <View style={st.dots}>
          {media.slice(0, 6).map((item: any, index: number) =>
            <View key={item.id} style={[st.dot, Math.min(page, 5) === index && { backgroundColor: mock.accent }]} />)}
        </View> : null}

        <View style={{ paddingHorizontal: 24, paddingTop: 11 }}>
          <View style={st.address}>
            <MapPin color={mock.muted} size={14} />
            <T v="caption" numberOfLines={1} style={{ flex: 1 }}>{[l.complex?.name, l.address, l.district_name].filter(Boolean).join(', ') || l.title}</T>
          </View>
          <View style={st.summary}>
            <T v="heading" style={tabular}>{money(l.price, l.currency)}</T>
            <T v="caption" numberOfLines={1} style={st.params}>{params(l) || l.title}</T>
            <Pressable accessibilityRole="button" accessibilityLabel={fav.active ? 'Убрать из избранного' : 'Сохранить в избранное'}
              onPress={fav.toggle} style={st.topIcon}>
              <Bookmark size={17} color={mock.accent} fill={fav.active ? mock.accent : 'transparent'} />
            </Pressable>
          </View>
          {priceKgs ? <T v="caption" style={tabular}>{priceKgs}{l.deal_type === 'RENT' ? ' в месяц' : ''}</T> : null}
          {l.description ? <>
            <T v="bodySm" style={{ marginTop: 8 }} numberOfLines={descOpen ? undefined : 4}>{l.description}</T>
            {l.description.length > 160 ? <MockButton title={descOpen ? 'Свернуть' : 'Читать полностью'} style={{ marginTop: 7 }}
              onPress={() => setDescOpen(!descOpen)} /> : null}
          </> : null}
          <View style={st.tags}>
            <T v="caption" color="#2B6EB5" style={[st.tag, { backgroundColor: '#DFECF9' }]}>{l.author.type_label || l.author.subtitle}</T>
            {l.price_dropped ? <T v="caption" color={colors.success} style={[st.tag, { backgroundColor: colors.successTint }]}>Цена снижена</T> : null}
            {l.author.verified ? <T v="caption" color={mock.accent} style={[st.tag, { backgroundColor: mock.tint }]}>Проверено</T> : null}
            {planIdx >= 0 ? <MockButton title="Планировка" onPress={() => openGallery(l.media.findIndex((item: any) => item.id === media[planIdx].id))} /> : null}
          </View>
          {l.lat != null && l.lng != null ? (
            <>
              <View style={mockLine} />
              <T v="subheading" weight={600} style={{ marginBottom: 12 }}>Ключевые места</T>
              <Pressable accessibilityRole="button" accessibilityLabel="Открыть на карте" onPress={openMap} style={st.map}>
                <MapView pointerEvents="none" style={StyleSheet.absoluteFill} scrollEnabled={false} zoomEnabled={false} rotateEnabled={false} pitchEnabled={false}
                  initialRegion={{ latitude: l.lat, longitude: l.lng, latitudeDelta: 0.01, longitudeDelta: 0.01 }}>
                  {l.location_approximate ? (
                    <Circle center={{ latitude: l.lat, longitude: l.lng }} radius={110} strokeWidth={2} strokeColor={mock.accent} fillColor={colors.emberGlow} />
                  ) : <Marker coordinate={{ latitude: l.lat, longitude: l.lng }} pinColor={mock.accent} />}
                </MapView>
                <T v="bodySm" weight={600} color={colors.ink} style={st.mapAddress}>
                  {l.location_approximate ? [l.city_name, l.district_name, 'Примерное расположение'].filter(Boolean).join(', ') :
                    [l.city_name, l.district_name, l.address].filter(Boolean).join(', ')}
                </T>
              </Pressable>
              <MockButton title="Посмотреть на карте" icon={ArrowUpRight} onPress={openMap} style={{ marginTop: 9 }} />
            </>
          ) : null}
          <View style={mockLine} />
          <T v="subheading" weight={600} style={{ marginBottom: 4 }}>Общая информация</T>
          {l.characteristics.map((item: any) => (
            <View key={item.code} style={st.characteristic}>
              <T v="bodySm" style={{ flex: 1 }}>{item.label}</T>
              <T v="bodySm" color={colors.ink} style={{ maxWidth: '52%', textAlign: 'right' }}>{item.value}</T>
            </View>
          ))}
          {l.deal_type === 'SALE' ? <PurchaseOptions onDragChange={setDraggingSlider} price={l.price} currency={l.currency} bargain={!!l.bargain}
            priceKgs={Number(l.price_kgs) || (l.currency === 'KGS' ? Number(l.price) : 0)} /> : null}
          {hasVideo ? <>
            <T v="subheading" weight={600} style={{ marginBottom: 10 }}>Видеообзор</T>
            <Pressable accessibilityRole="button" accessibilityLabel="Смотреть видеообзор" style={st.review}
              onPress={() => openGallery(videoIndex)}>
              {l.media[videoIndex].poster || media[0]?.url ? <Image source={l.media[videoIndex].poster || media[0].url} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
              <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrimSoft }]} />
              <T v="bodySm" color={colors.paper}>Обзор объекта</T>
              <Play size={24} color={colors.paper} />
            </Pressable>
          </> : null}
          {l.complex ? <MockButton title={l.complex.name} onPress={() => router.push(`/complex/${l.complex.id}`)} style={{ marginTop: 15 }} /> : null}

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
              <T v="caption">На Кирпичах с {date(l.author.since, true)}</T>
              {l.author.rating ? <View style={st.address}>
                <Star size={12} color={mock.accent} />
                <T v="caption">{l.author.rating} ({l.author.reviews_count})</T>
              </View> : null}
            </View>
            {l.author.pro_id ? <ChevronRight color={colors.steel} size={22} /> : null}
          </Pressable>

          {l.author.coauthors?.length ? <T v="bodySm" style={{ marginTop: 10 }}>Соавторы · {l.author.coauthors.join(', ')}</T> : null}

          {!l.is_own && l.channels?.some((channel: string) => ['whatsapp', 'telegram'].includes(channel)) ?
            <Button title="WhatsApp и Telegram" variant="ghost" onPress={() =>
              requireAuth(() => setContact('message'), 'Войдите, чтобы связаться с автором')} /> : null}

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
              <View style={[st.address, { marginTop: 12 }]}>
                <T v="bodySm" weight={500} color={colors.ink}>{l.has_report ? 'Открыть отчёт' : 'Узнать аналитику'}</T>
                <ArrowRight size={15} color={colors.ink} />
              </View>
            </Pressable>
          ) : null}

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

          <CommentsBlock target={{ kind: 'listing', id: l.id }} />

          {/* Похожие */}
          {similar.data?.length ? (
            <View style={{ marginTop: 32 }}>
              <T v="title" style={{ marginBottom: 12 }}>Другие варианты</T>
              <View style={{ gap: 18 }}>
                {similar.data.map((item: any) => <ListingCard key={item.id} item={item} width={GW} mockup
                  onPress={() => router.push(`/listing/${item.id}`)} />)}
              </View>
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
            <Button title="Написать" variant="secondary" icon={<MessageSquare color={colors.ink} size={22} strokeWidth={1.5} />} style={{ flex: 1 }} loading={openingChat} onPress={openChat} />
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
  topBar: { marginHorizontal: 24, height: 43, flexDirection: 'row', alignItems: 'center', gap: 8 },
  topIcon: { borderWidth: StyleSheet.hairlineWidth, borderColor: mock.line, width: 31, height: 31, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
  gallery: { width: GW, height: GH, marginTop: 12, marginHorizontal: 24, borderRadius: 11, overflow: 'hidden', backgroundColor: mock.track },
  expand: { position: 'absolute', top: 12, right: 12, padding: 5, borderRadius: 7, backgroundColor: colors.scrimSoft },
  reviewPill: { position: 'absolute', bottom: 12, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 15, backgroundColor: '#335E88DF' },
  dots: { alignSelf: 'center', borderRadius: 12, backgroundColor: '#D9D7D4', flexDirection: 'row', paddingHorizontal: 8, paddingVertical: 5, gap: 4, marginTop: 10 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.paper },
  address: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  params: { flex: 1, paddingLeft: 7, borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: mock.line },
  tags: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7, marginTop: 12 },
  tag: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 13 },
  map: { height: 198, borderRadius: 14, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: mock.track },
  mapAddress: { margin: 9, padding: 8, borderRadius: 7, backgroundColor: colors.glass, alignSelf: 'flex-start' },
  characteristic: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 5 },
  review: { height: 175, overflow: 'hidden', borderRadius: 12, backgroundColor: colors.carbon, padding: 13, justifyContent: 'space-between' },
  card: { borderWidth: 1, borderColor: colors.mist, borderRadius: 20, padding: 16 },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.paper, borderTopWidth: 1, borderTopColor: colors.fog },
});
