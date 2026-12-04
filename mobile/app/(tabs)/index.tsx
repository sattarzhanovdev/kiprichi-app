import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Bell, ChevronDown, ClipboardList, Construction, Gift, House, MapPin, Search, Store } from 'lucide-react-native';
import React from 'react';
import { Dimensions, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { get } from '@/api/client';
import { BrickIcon } from '@/components/BrickIcon';
import { ListingCard } from '@/components/ListingCard';
import { Chip, ErrorState, Skeleton, T, tabular } from '@/components/ui';
import { track } from '@/lib/analytics';
import { money, num } from '@/lib/format';
import { useMe, useUnread } from '@/lib/hooks';
import { useSearch } from '@/stores/search';
import { useSession } from '@/stores/session';
import { colors, radius } from '@/theme/tokens';

const W = Dimensions.get('window').width;
const CARD_W = W - 32 - 40;

const TILES = [
  { code: 'apartment', label: 'Квартиры', Icon: ClipboardList },
  { code: 'house', label: 'Дома и\nучастки', Icon: House },
  { code: 'commercial', label: 'Коммер-\nческая', Icon: Store },
  { code: 'new_building', label: 'Ново-\nстройки', Icon: Construction },
];

/** C-01: главная B2C. Блоки и их порядок приходят с backend (контент-конфигурация). */
export default function Home() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { access, cityId, cityName, requireAuth } = useSession();
  const me = useMe();
  const unread = useUnread();
  const search = useSearch();
  const home = useQuery({ queryKey: ['home', cityId], queryFn: () => get('/catalog/home/', { city: cityId }) });

  const go = (f: any) => {
    search.replace({ deal: 'SALE', ...f });
    router.push('/search');
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={home.isRefetching} onRefresh={() => { home.refetch(); me.refetch(); unread.refetch(); }} tintColor={colors.ember} />}
      >
        {/* Шапка: город, баланс кирпичей, уведомления */}
        <View style={[st.row, { paddingHorizontal: 16, height: 56 }]}>
          <Pressable onPress={() => router.push('/city')} style={st.row} accessibilityLabel="Сменить город">
            <T v="display" style={{ fontSize: 30 }}>{cityName}</T>
            <ChevronDown color={colors.ink} size={24} style={{ marginLeft: 6 }} />
          </Pressable>
          <View style={{ flex: 1 }} />
          {access ? (
            <Pressable onPress={() => router.push('/rewards')} style={st.balance} accessibilityLabel="Кошелёк кирпичей">
              <BrickIcon />
              <T v="subheading" style={[tabular, { marginLeft: 8 }]}>{num(me.data?.balance ?? 0)}</T>
            </Pressable>
          ) : null}
          <Pressable onPress={() => requireAuth(() => router.push('/notifications'), 'Войдите, чтобы видеть уведомления')} style={{ marginLeft: 16, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Уведомления">
            <Bell color={colors.ink} size={26} strokeWidth={1.75} />
            {unread.data ? <View style={st.dot} /> : null}
          </Pressable>
        </View>

        {/* Строка поиска */}
        <Pressable onPress={() => { track('search'); router.push({ pathname: '/search', params: { focus: '1' } }); }} style={st.searchBar}>
          <Search color={colors.steel} size={22} strokeWidth={1.75} />
          <T v="body" color={colors.steel} style={{ marginLeft: 12, fontSize: 17 }}>Район, ЖК, улица…</T>
        </Pressable>

        {/* Чипы сделки */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }} style={{ marginTop: 16, flexGrow: 0 }}>
          <Chip label="Купить" selected onPress={() => go({ deal: 'SALE' })} style={st.bigChip} />
          <Chip label="Снять" onPress={() => go({ deal: 'RENT' })} style={st.bigChip} />
          <Chip label="Новостройки" onPress={() => go({ category: 'new_building' })} style={st.bigChip} />
          <Chip label="На карте" icon={<MapPin size={18} color={colors.ink} strokeWidth={1.75} />} onPress={() => router.push('/map')} style={st.bigChip} />
        </ScrollView>

        {/* Плитки категорий */}
        <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 16, marginTop: 24 }}>
          {TILES.map(({ code, label, Icon }) => (
            <Pressable key={code} onPress={() => go({ category: code })} style={st.tile} accessibilityLabel={label.replace('\n', ' ')}>
              <Icon color={colors.ink} size={28} strokeWidth={1.5} />
              <T v="body" weight={500} style={{ marginTop: 'auto', fontSize: 15, lineHeight: 19 }}>{label}</T>
            </Pressable>
          ))}
        </View>

        {home.isLoading ? <HomeSkeleton /> : home.error ? <ErrorState error={home.error} onRetry={home.refetch} /> : null}

        {(home.data?.blocks || []).map((b: any, idx: number) => {
          if (b.type === 'listings') {
            return (
              <View key={idx} style={{ marginTop: 40 }}>
                <BlockTitle title={b.title} action="Все" onAction={() => go({ sort: 'new' })} />
                <FlatList
                  data={b.items}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  keyExtractor={(i: any) => i.id}
                  contentContainerStyle={{ paddingHorizontal: 16, gap: 16 }}
                  snapToInterval={CARD_W + 16}
                  decelerationRate="fast"
                  renderItem={({ item }) => <ListingCard item={item} width={CARD_W} />}
                />
              </View>
            );
          }
          if (b.type === 'reels') {
            return (
              <View key={idx} style={{ marginTop: 40 }}>
                <BlockTitle title={b.title} action="Смотреть" onAction={() => router.push('/reels')} />
                <FlatList
                  data={b.items}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  keyExtractor={(i: any) => i.id}
                  contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
                  renderItem={({ item }) => (
                    <Pressable onPress={() => router.push({ pathname: '/reels', params: { start: item.id } })} style={st.reel}>
                      <Image source={{ uri: item.poster_url }} style={StyleSheet.absoluteFill} contentFit="cover" />
                      <View style={st.reelShade} />
                      <View style={{ position: 'absolute', left: 10, right: 10, bottom: 10 }}>
                        {item.listing ? <T v="bodySm" weight={600} color={colors.paper} style={tabular}>{money(item.listing.price, item.listing.currency)}</T> : null}
                        <T v="caption" color={colors.paper} numberOfLines={2}>{item.caption}</T>
                      </View>
                    </Pressable>
                  )}
                />
              </View>
            );
          }
          if (b.type === 'complexes') {
            return (
              <View key={idx} style={{ marginTop: 40 }}>
                <BlockTitle title={b.title} action="Все" onAction={() => go({ category: 'new_building' })} />
                <FlatList
                  data={b.items}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  keyExtractor={(i: any) => i.id}
                  contentContainerStyle={{ paddingHorizontal: 16, gap: 16 }}
                  renderItem={({ item }) => (
                    <Pressable onPress={() => router.push(`/complex/${item.id}`)} style={{ width: 240 }}>
                      <Image source={{ uri: item.cover_url }} style={{ width: 240, height: 160, borderRadius: radius.card, backgroundColor: colors.fog }} contentFit="cover" />
                      <T v="subheading" weight={600} style={{ marginTop: 10 }} numberOfLines={1}>{item.name}</T>
                      <T v="bodySm" numberOfLines={1}>{item.district_name} р-н · {item.deadline}</T>
                      <T v="bodySm" color={colors.ink} style={tabular}>от {num(item.price_m2_from)} $/м²</T>
                    </Pressable>
                  )}
                />
              </View>
            );
          }
          if (b.type === 'banner') {
            const realtor = b.code === 'realtor';
            return (
              <Pressable
                key={idx}
                onPress={() => (realtor ? requireAuth(() => router.push('/realtor-request'), 'Войдите, чтобы подобрать риелтора') : router.push('/rewards/quests'))}
                style={[st.banner, !realtor && { backgroundColor: colors.fog }]}
              >
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <T v="heading" color={realtor ? colors.paper : colors.ink}>{b.title}</T>
                  <T v="bodySm" color={realtor ? colors.mist : colors.graphite} style={{ marginTop: 4 }}>{b.subtitle}</T>
                </View>
                {realtor ? (
                  <View style={st.bannerBtn}><T v="body" weight={600} color={colors.paper}>{b.action}</T></View>
                ) : (
                  <Gift color={colors.ember} size={32} strokeWidth={1.5} />
                )}
              </Pressable>
            );
          }
          return null;
        })}
      </ScrollView>
    </View>
  );
}

function BlockTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={[st.row, { paddingHorizontal: 16, marginBottom: 16 }]}>
      <T v="title" style={{ flex: 1, fontSize: 26, lineHeight: 32 }}>{title}</T>
      {action ? <Pressable onPress={onAction} hitSlop={8}><T v="body" weight={500} style={{ fontSize: 17 }}>{action}</T></Pressable> : null}
    </View>
  );
}

function HomeSkeleton() {
  return (
    <View style={{ padding: 16, marginTop: 24 }}>
      <Skeleton w={180} h={28} />
      <Skeleton h={CARD_W * 0.75} r={12} style={{ marginTop: 16, width: CARD_W }} />
      <Skeleton w={140} h={22} style={{ marginTop: 12 }} />
      <Skeleton w={220} h={16} style={{ marginTop: 8 }} />
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  balance: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.fog, borderRadius: radius.card, height: 48, paddingHorizontal: 14 },
  dot: { position: 'absolute', top: 6, right: 6, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.ember },
  searchBar: { marginHorizontal: 16, marginTop: 16, height: 64, borderRadius: 20, backgroundColor: colors.fog, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 22 },
  bigChip: { height: 48, paddingHorizontal: 18 },
  tile: { flex: 1, aspectRatio: 1, borderRadius: 16, backgroundColor: colors.fog, padding: 12 },
  reel: { width: 132, height: 220, borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.carbon },
  reelShade: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.overlay, opacity: 0.6 },
  banner: { marginHorizontal: 16, marginTop: 32, borderRadius: 20, backgroundColor: colors.abyss, padding: 22, flexDirection: 'row', alignItems: 'center' },
  bannerBtn: { borderWidth: 1, borderColor: colors.graphite, borderRadius: radius.button, paddingHorizontal: 20, height: 48, alignItems: 'center', justifyContent: 'center' },
});
