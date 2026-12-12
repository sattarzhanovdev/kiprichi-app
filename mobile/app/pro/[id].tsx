import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Heart, Map as MapIcon, MessageCircle, Phone, Play, Send, Star, Users } from 'lucide-react-native';
import React, { useState } from 'react';
import { Dimensions, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { del, get, post } from '@/api/client';
import { ComplaintSheet } from '@/components/ListingSheets';
import { mock } from '@/components/Mockup';
import { Pressable } from '@/components/Pressable';
import { Button, Header, IconButton, ListRow, Loader, Sheet, T, tabular, toast } from '@/components/ui';
import { date, money, num, plural } from '@/lib/format';
import { useFavorite } from '@/lib/hooks';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

// Размеры сняты с макета «профиль.png» (кадр 375 pt): поля 25, карточка 310 × 200, шаг фото 325.
const W = Dimensions.get('window').width;
const PAD = 25;
const CARD = W - PAD - 40;
const PHOTO_H = Math.round(CARD * 0.645);
const SPEC: Record<string, string> = { SALE: 'Продажа', RENT: 'Аренда', NEW_BUILDING: 'Новостройки', COMMERCIAL: 'Коммерция' };
const DEALS = [{ key: 'all', label: 'Все публикации' }, { key: 'SALE', label: 'Продажа' }, { key: 'RENT', label: 'Аренда' }] as const;
const BLUE = '#2F6FEB';
const BLUE_TINT = '#DCE8FC';
const OBJ: [string, string, string] = ['объект', 'объекта', 'объектов'];

/**
 * C-41: публичный профиль специалиста точно по макету «профиль.png»: обложка со скруглением снизу,
 * квадратный аватар, бейдж роли, публикации с листаемыми фото, видеообзоры. Блок статистики, теги и
 * «На Кирпичах с…» сохранены. Внизу две компактные кнопки — «Связаться» и «Консультация».
 */
export default function ProProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { requireAuth } = useSession();
  const q = useQuery({ queryKey: ['pro', id], queryFn: () => get(`/catalog/pros/${id}/`) });
  const [fav, setFav] = useState<boolean | null>(null);
  const [complaint, setComplaint] = useState(false);
  const [contacts, setContacts] = useState(false);
  const [deal, setDeal] = useState<(typeof DEALS)[number]['key']>('all');
  const [busy, setBusy] = useState(false);
  if (q.isLoading || !q.data) return <Loader />;
  const p = q.data;
  const isFav = fav ?? p.is_favorite;
  const listings: any[] = p.listings ?? [];
  const reels: any[] = p.reels ?? [];
  const sold = Number(p.sold_count ?? 0);
  const shown = listings.filter((l) => deal === 'all' || l.deal_type === deal);
  const cover = listings.find((l) => l.photos?.[0])?.photos?.[0];
  const toggleFav = () => requireAuth(async () => {
    setFav(!isFav);
    try {
      if (isFav) await del('/me/favorites/', { pro_id: p.id }, { b2c: true });
      else await post('/me/favorites/', { pro_id: p.id }, { b2c: true });
    } catch (e: any) { setFav(isFav); toast(e.message); }
  });
  // Чат в «Кирпичах» привязан к объявлению — открываем его по первому объекту специалиста.
  const openChat = (greeting?: string) => requireAuth(async () => {
    const first = listings[0];
    if (!first) { setContacts(true); return; }
    setBusy(true);
    try {
      const conversation = await post<{ id: string }>(`/catalog/listings/${first.id}/chat/`, {});
      if (greeting) await post(`/chat/${conversation.id}/`, { text: greeting });
      router.push({ pathname: '/messages/[id]', params: { id: conversation.id } });
    } catch (e: any) {
      toast(e?.message || 'Не удалось открыть чат');
    } finally {
      setBusy(false);
    }
  }, 'Войдите, чтобы связаться со специалистом');

  return (
    <View style={{ flex: 1, backgroundColor: mock.paper }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 110 + insets.bottom }} showsVerticalScrollIndicator={false}>
        {/* Обложка: фото во всю ширину, заходит под статус-бар, снизу скругление. */}
        <View style={[s.cover, { height: 190 + insets.top }]}>
          {cover ? <Image source={cover} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0 }}>
            <Header transparent right={<IconButton label={isFav ? 'Убрать из избранного' : 'В избранное'} onPress={toggleFav}>
              <View style={s.glassCircle}><Heart color={isFav ? colors.ember : colors.ink} fill={isFav ? colors.ember : 'transparent'} size={19} /></View>
            </IconButton>} />
          </View>
        </View>

        <View style={s.head}>
          <View style={s.avatar}>
            {p.photo ? <Image source={{ uri: p.photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
              : <T v="title" color={colors.ember}>{p.initials}</T>}
          </View>
          <View style={[s.row, { marginTop: 14, alignItems: 'flex-start', gap: 12 }]}>
            <View style={{ flex: 1 }}>
              <T style={s.name} numberOfLines={2}>{p.name}</T>
              <T v="bodySm" color={colors.steel} style={{ marginTop: 4 }}>{num(p.listings_count)} {plural(p.listings_count, OBJ)} недвижимости</T>
              <T v="bodySm" color={colors.steel}>Продано: {num(sold)} {plural(sold, OBJ)}</T>
            </View>
            {p.type_label ? (
              <View style={s.role}>
                <Users size={18} color={BLUE} />
                <T v="body" weight={500} color={BLUE} numberOfLines={1} style={{ flexShrink: 1 }}>{p.type_label}</T>
              </View>
            ) : null}
          </View>

          {/* Сохранено со старого экрана: статистика, теги, дата регистрации. */}
          <View style={[s.row, { gap: 8, marginTop: 20 }]}>
            <Stat icon={<Star size={16} color={colors.ember} fill={colors.ember} />} value={String(p.rating)} label={`${p.reviews_count} отзывов`} />
            <Stat value={String(p.experience_years)} label="лет опыта" />
            <Stat value={String(p.listings_count)} label="объектов" />
          </View>
          {p.about ? <T v="body" style={{ marginTop: 16 }}>{p.about}</T> : null}
          {(p.specializations?.length || p.districts?.length) ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
              {p.specializations.map((x: string) => <View key={x} style={s.tag}><T v="bodySm" weight={600} color={colors.graphite}>{SPEC[x] || x}</T></View>)}
              {p.districts.map((d: string) => <View key={d} style={s.tag}><T v="bodySm" weight={600} color={colors.graphite}>{d} р-н</T></View>)}
            </View>
          ) : null}
          <T v="bodySm" color={colors.steel} style={{ marginTop: 12 }}>На Кирпичах с {date(p.since, true)}</T>
        </View>

        <T style={[s.section, { marginTop: 28 }]}>Все публикации</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: PAD, gap: 6 }}>
          {DEALS.map((d) => {
            const on = deal === d.key;
            return (
              <Pressable key={d.key} onPress={() => setDeal(d.key)} accessibilityRole="button" accessibilityState={{ selected: on }}
                style={[s.filter, on && { backgroundColor: mock.tint }]}>
                <T v="body" weight={500} color={on ? colors.ember : colors.steel}>{d.label}</T>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={{ marginTop: 18, gap: 28 }}>
          {shown.map((l) => <ProListing key={l.id} l={l} onOpen={() => router.push(`/listing/${l.id}`)} />)}
          {!shown.length ? <T v="bodySm" style={{ paddingHorizontal: PAD }}>Здесь пока нет объектов</T> : null}
        </View>

        {reels.length ? <>
          <View style={s.divider} />
          <T style={s.section}>Видеообзор</T>
          <View style={{ gap: 14, paddingHorizontal: PAD }}>
            {reels.map((r) => (
              <Pressable key={r.id} style={s.video} accessibilityRole="button" accessibilityLabel={r.caption || 'Видеообзор'}
                onPress={() => router.push({ pathname: '/reels', params: { start: r.id } })}>
                <Image source={r.poster_url} style={StyleSheet.absoluteFill} contentFit="cover" />
                <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.18)' }]} />
                <T style={s.videoTitle} numberOfLines={2}>{r.caption || r.listing?.title || 'Обзор объекта'}</T>
                <View style={s.videoPlay}><Play size={13} color={colors.paper} fill={colors.paper} /></View>
                {r.duration ? <T style={s.videoTime}>{clock(r.duration)}</T> : null}
              </Pressable>
            ))}
          </View>
        </> : null}

        <Button title="Пожаловаться на профиль" variant="ghost" onPress={() => requireAuth(() => setComplaint(true))} style={{ alignSelf: 'flex-start', marginTop: 20, marginLeft: PAD - 6 }} />
      </ScrollView>

      <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Button title="Связаться" small style={{ flex: 1 }} loading={busy} onPress={() => setContacts(true)} />
        <Button title="Консультация" small variant="secondary" style={{ flex: 1 }} disabled={busy}
          onPress={() => openChat('Здравствуйте! Хочу получить консультацию.')} />
      </View>

      <Sheet visible={contacts} onClose={() => setContacts(false)} title="Связаться">
        {listings.length ? <ListRow title="Написать в чат" left={<MessageCircle size={20} color={colors.ink} />} onPress={() => { setContacts(false); openChat(); }} /> : null}
        {p.phone ? <ListRow title="Позвонить" subtitle={p.phone} left={<Phone size={20} color={colors.ink} />}
          onPress={() => requireAuth(() => Linking.openURL(`tel:${p.phone}`), 'Войдите, чтобы позвонить')} /> : null}
        {p.whatsapp ? <ListRow title="WhatsApp" left={<MessageCircle size={20} color={colors.success} />}
          onPress={() => requireAuth(() => Linking.openURL(`https://wa.me/${p.whatsapp.replace(/\D/g, '')}`))} /> : null}
        {p.telegram ? <ListRow title="Telegram" left={<Send size={20} color={colors.ink} />}
          onPress={() => requireAuth(() => Linking.openURL(`https://t.me/${String(p.telegram).replace(/^@/, '')}`))} /> : null}
      </Sheet>
      <ComplaintSheet visible={complaint} onClose={() => setComplaint(false)} targetType="profile" targetId={p.id} />
    </View>
  );
}

/** Публикация по макету: листаемые фото с плашками и точками, под ними адрес, цена и параметры, сердечко. */
function ProListing({ l, onOpen }: { l: any; onOpen: () => void }) {
  const [page, setPage] = useState(0);
  const { active, toggle } = useFavorite(l.id, !!l.is_favorite);
  const photos: (string | null)[] = l.photos?.length ? l.photos : [null];
  const chips = [l.author_type_label, l.price_dropped ? 'Цена снижена' : null].filter(Boolean) as string[];
  const params = [l.rooms && `${l.rooms}-комн.`, l.area && `${num(l.area)}м²`, l.floor && `${l.floor} этаж`].filter(Boolean) as string[];
  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast" snapToInterval={CARD + 15}
        contentContainerStyle={{ paddingHorizontal: PAD, gap: 15 }}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / (CARD + 15)))}>
        {photos.map((src, i) => (
          <Pressable key={`${src}-${i}`} onPress={onOpen} feedback="none" accessibilityRole="button" accessibilityLabel={l.title || 'Объявление'} style={s.photo}>
            {src ? <Image source={src} recyclingKey={src} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
            {chips.length ? (
              <View style={s.chips}>{chips.map((c) => <View key={c} style={s.chip}><T v="bodySm" color={colors.paper}>{c}</T></View>)}</View>
            ) : null}
            {photos.length > 1 ? (
              <View style={s.dots}>{photos.map((_, k) => <View key={k} style={[s.dot, k === page && { backgroundColor: colors.ember }]} />)}</View>
            ) : null}
          </Pressable>
        ))}
      </ScrollView>
      <View style={[s.row, { paddingHorizontal: PAD, marginTop: 12, gap: 12 }]}>
        <Pressable onPress={onOpen} feedback="none" style={{ flex: 1 }} accessibilityRole="button">
          {l.address || l.district_name ? (
            <View style={[s.row, { gap: 6 }]}>
              <MapIcon size={18} color={colors.steel} strokeWidth={1.6} />
              <T v="body" color={colors.steel} numberOfLines={1} style={{ flex: 1 }}>{l.address || l.district_name}</T>
            </View>
          ) : null}
          <View style={[s.row, { marginTop: 6, flexWrap: 'wrap' }]}>
            <T style={[s.price, tabular]}>{money(l.price, l.currency)}</T>
            {params.length ? <View style={s.bar} /> : null}
            {params.map((x, k) => (
              <React.Fragment key={x}>
                {k ? <View style={s.sep} /> : null}
                <T v="body" color={colors.graphite}>{x}</T>
              </React.Fragment>
            ))}
          </View>
        </Pressable>
        <Pressable onPress={toggle} style={s.heart} accessibilityRole="button" accessibilityLabel={active ? 'Убрать из избранного' : 'В избранное'}>
          <Heart size={20} color={colors.ember} fill={active ? colors.ember : 'transparent'} />
        </Pressable>
      </View>
    </View>
  );
}

function Stat({ value, label, icon }: { value: string; label: string; icon?: React.ReactNode }) {
  return (
    <View style={s.stat}>
      <View style={[s.row, { gap: 6 }]}>{icon}<T v="heading">{value}</T></View>
      <T v="bodySm" color={colors.steel} numberOfLines={1} style={{ marginTop: 2 }}>{label}</T>
    </View>
  );
}

const clock = (sec: number) => {
  const t = Math.round(sec);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  cover: { backgroundColor: mock.track, overflow: 'hidden', borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  glassCircle: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.glass, alignItems: 'center', justifyContent: 'center' },
  head: { paddingHorizontal: PAD, marginTop: -33 },
  avatar: { width: 58, height: 58, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.emberTint, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: colors.paper },
  name: { fontFamily: 'Gilroy-Medium', fontSize: 22, lineHeight: 27, color: colors.ink },
  role: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 34, paddingHorizontal: 16, borderRadius: 17, backgroundColor: BLUE_TINT, marginTop: 6, maxWidth: 170 },
  stat: { flex: 1, backgroundColor: colors.paper, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 14 },
  tag: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: mock.track, justifyContent: 'center' },
  section: { fontFamily: 'Gilroy-Medium', fontSize: 20, lineHeight: 25, color: colors.ink, paddingHorizontal: PAD, marginBottom: 12 },
  filter: { height: 38, paddingHorizontal: 16, borderRadius: 19, justifyContent: 'center' },
  photo: { width: CARD, height: PHOTO_H, borderRadius: 16, overflow: 'hidden', backgroundColor: mock.track },
  chips: { position: 'absolute', top: 14, left: 13, right: 13, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { height: 25, paddingHorizontal: 10, borderRadius: 13, borderWidth: 1, borderColor: colors.paper, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.12)' },
  dots: { position: 'absolute', left: 13, bottom: 12, flexDirection: 'row', gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.9)' },
  price: { fontFamily: 'Gilroy-Semibold', fontSize: 18, lineHeight: 24, color: colors.ink },
  bar: { width: 1, height: 18, backgroundColor: colors.steel, marginHorizontal: 8 },
  sep: { width: 4, height: 4, borderRadius: 2, backgroundColor: mock.line, marginHorizontal: 8 },
  heart: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: mock.line, marginHorizontal: PAD, marginTop: 28, marginBottom: 20 },
  video: { width: CARD, height: Math.round(CARD * 0.66), borderRadius: 16, overflow: 'hidden', backgroundColor: colors.carbon },
  videoTitle: { position: 'absolute', top: 20, left: 16, right: 16, fontFamily: 'Gilroy-Regular', fontSize: 17, lineHeight: 22, color: colors.paper },
  videoPlay: { position: 'absolute', left: 16, bottom: 14, width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: colors.paper, alignItems: 'center', justifyContent: 'center', paddingLeft: 2 },
  videoTime: { position: 'absolute', right: 16, bottom: 16, fontFamily: 'Gilroy-Regular', fontSize: 15, lineHeight: 18, color: colors.paper },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, paddingHorizontal: PAD, paddingTop: 10,
    backgroundColor: mock.paper, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: mock.line },
});
