import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ArrowUpRight, Bell, ChevronDown, ChevronRight, Gift, MessageSquare, SlidersHorizontal } from 'lucide-react-native';
import React from 'react';
import { Dimensions, FlatList, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { get } from '@/api/client';
import { ChatBadge, useChatUnread } from '@/components/ChatNotifications';
import { mock, MockButton } from '@/components/Mockup';
import { BoardCard, ComplexCarousel, DealsCard, EditorialCard, FeatureRow, ListingGrid } from '@/components/HomeSections';
import { Avatar, ErrorState, Skeleton, T, tabular } from '@/components/ui';
import { track } from '@/lib/analytics';
import { money, num } from '@/lib/format';
import { useMe, useUnread } from '@/lib/hooks';
import { useSearch } from '@/stores/search';
import { useSession } from '@/stores/session';
import { colors, radius } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

const W = Dimensions.get('window').width;
const CARD_W = W - 32 - 40;

/** C-01: главная B2C. Блоки и их порядок приходят с backend (контент-конфигурация). */
export default function Home() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { access, cityId, cityName, requireAuth, openCabinets } = useSession();
  const me = useMe();
  const recent = useQuery({
    queryKey: ['notifications', 'home', me.data?.id],
    queryFn: () => get('/me/notifications/', { cabinet: 'b2c', page_size: 1 }, { b2c: true }),
    enabled: !!access && !!me.data?.id,
    refetchInterval: access ? 10000 : false,
  });
  const own = useQuery({
    queryKey: ['my-properties', 'home', me.data?.id],
    queryFn: () => get('/properties/', { page_size: 8 }, { b2c: true }),
    enabled: !!access && !!me.data?.id,
  });
  const unread = useUnread();
  const unreadMessages = useChatUnread().data?.count ?? 0;
  const search = useSearch();
  const home = useQuery({ queryKey: ['home', cityId], queryFn: () => get('/catalog/home/', { city: cityId }) });

  const go = (f: any) => {
    search.replace({ deal: 'SALE', ...f });
    router.push('/search');
  };

  const listings = (home.data?.blocks ?? []).find((block: any) => block.type === 'listings')?.items ?? [];
  const complexCover = (home.data?.blocks ?? []).find((block: any) => block.type === 'complexes')?.items?.[0]?.cover_url;
  const latest = recent.data?.results?.[0];
  const ownListings = own.data?.results?.filter((item: any) => item.listing?.status === 'PUBLISHED') ?? [];
  const shortcuts = [
    { title: 'Профиль', image: require('../../assets/home-shortcuts/profile.png'), position: st.profileArt, action: () => router.push('/profile') },
    { title: 'B2B', image: require('../../assets/home-shortcuts/b2b.png'), position: st.b2bArt, action: () => requireAuth(() => openCabinets(true), 'Войдите, чтобы выбрать кабинет') },
    { title: 'Личный риелтор', image: require('../../assets/home-shortcuts/realtor.png'), position: st.realtorArt, action: () => requireAuth(() => router.push('/realtor-request'), 'Войдите, чтобы подобрать риелтора') },
    { title: 'Промокоды', image: require('../../assets/home-shortcuts/bricks.png'), position: st.bricksArt, action: () => requireAuth(() => router.push('/rewards/referral'), 'Войдите, чтобы получить код') },
  ];
  const firstName = me.data?.name?.trim().split(/\s+/)[0];

  return (
    <View style={{ flex: 1, backgroundColor: mock.paper }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={home.isRefetching} onRefresh={() => { home.refetch(); me.refetch(); unread.refetch(); if (access) void recent.refetch(); }} tintColor={colors.ember} />}
      >
        {/* Шапка: город, баланс кирпичей, уведомления */}
        <View style={[st.row, { paddingHorizontal: 24, height: 51 }]}>
          <Pressable
            onPress={() => router.push('/city')}
            style={({ pressed }) => [st.row, { flexShrink: 1, opacity: pressed ? 0.65 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel={`${cityName}. Сменить город`}
          >
            <Avatar name={me.data?.name || cityName || 'Кыргызстан'} uri={me.data?.avatar_url} size={42} />
            <View style={{ flexShrink: 1, marginLeft: 9, borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: mock.line, paddingLeft: 8 }}>
              <View style={[st.row, { gap: 4 }]}>
                <T v="bodySm" weight={600} color={colors.ink} numberOfLines={1} style={{ flexShrink: 1 }}>{cityName}</T>
                <ChevronDown size={16} strokeWidth={2} color={colors.ink} />
              </View>
              <T v="caption">Кыргызстан</T>
            </View>
          </Pressable>
          <View style={{ flex: 1 }} />
          <Pressable style={st.headerIcon} accessibilityLabel={unreadMessages ? `Сообщения, непрочитанных: ${unreadMessages}` : 'Сообщения'} onPress={() => router.push('/messages')}>
            <View style={st.headerCircle}><MessageSquare color={colors.ink} size={18} strokeWidth={1.8} /></View>
            <View style={st.chatBadge}><ChatBadge count={unreadMessages} /></View>
          </Pressable>
          <Pressable onPress={() => requireAuth(() => router.push('/notifications'), 'Войдите, чтобы видеть уведомления')} style={[st.headerIcon, { marginLeft: 10 }]} accessibilityLabel="Уведомления">
            <View style={st.headerCircle}><Bell color={colors.ink} size={18} strokeWidth={1.8} /></View>
            {unread.data ? <View style={st.dot} /> : null}
          </Pressable>
        </View>

        <T v="display" style={st.greeting}>{firstName ? `Здравствуйте, ${firstName}!` : 'Найдите свой дом'}</T>

        <View style={st.featureGrid}>
          <HomeFeature title="Добавить недвижимость" fallback={require('../../assets/home-features/add.webp')} photo={listings[0]?.photos?.[0]} style={st.featureMain}
            onPress={() => requireAuth(() => router.push('/sell'), 'Войдите, чтобы добавить недвижимость')} />
          <View style={{ flex: 1, gap: 8 }}>
            <HomeFeature title="Ярмарка недвижимости" fallback={require('../../assets/home-features/fair.webp')} photo={complexCover || listings[1]?.photos?.[0]} style={{ flex: 1 }}
              onPress={() => go({})} />
            <HomeFeature title="Тарифы и баланс" fallback={require('../../assets/home-features/balance.webp')} photo={listings[2]?.photos?.[0]} style={{ flex: 1 }}
              onPress={() => requireAuth(() => router.push('/rewards'), 'Войдите, чтобы посмотреть баланс')} />
          </View>
        </View>

        <View style={st.shortcutRow}>
          {shortcuts.map(({ title, image, position, action }) => (
            <Pressable key={title} onPress={action} style={st.tile} accessibilityRole="button">
              <View style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden>
                <Image source={image} style={[st.tileImage, position]} contentFit="contain" />
              </View>
              <T v="micro" weight={600} color={colors.ink} numberOfLines={2} style={st.tileLabel}>{title}</T>
            </Pressable>
          ))}
        </View>

        <View style={st.searchBar}>
          <Pressable accessibilityRole="button" onPress={() => { track('search'); router.push({ pathname: '/search', params: { focus: '1' } }); }}
            style={{ flex: 1, paddingVertical: 12 }}>
            <T v="bodySm" color={colors.graphite}>Найти: квартиры / апартаменты</T>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Выбор критериев" style={st.filter}
            onPress={() => router.push({ pathname: '/filters', params: { from: 'home' } })}>
            <SlidersHorizontal color={mock.muted} size={15} />
          </Pressable>
        </View>

        {access ? <View style={st.notifications}>
          <T v="subheading" weight={600}>Последние уведомления</T>
          {latest ? <Pressable style={[st.row, { marginTop: 9, gap: 9 }]} onPress={() => router.push('/notifications')}>
            <View style={st.noticeIcon}><Bell size={20} color={mock.accent} /></View>
            <View style={{ flex: 1 }}>
              <T v="bodySm" weight={600} color={colors.ink} numberOfLines={1}>{latest.title}</T>
              {latest.body ? <T v="caption" numberOfLines={2}>{latest.body}</T> : null}
            </View>
            {!latest.read_at ? <T v="micro" color={colors.success}>Новое</T> : null}
          </Pressable> : <T v="bodySm" style={{ marginTop: 5 }}>Пока нет уведомлений</T>}
          <MockButton title="Посмотреть все" onPress={() => router.push('/notifications')} style={{ alignSelf: 'center', marginTop: 10 }} />
        </View> : null}

        {access && ownListings.length ? <View style={{ marginTop: 13 }}>
          <BlockTitle title="Ваши объявления" action="Все" onAction={() => router.push('/my-listings')} />
          <FlatList horizontal data={ownListings} showsHorizontalScrollIndicator={false}
            keyExtractor={(item: any) => item.id} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
            renderItem={({ item }) => <Pressable style={{ width: CARD_W }} accessibilityRole="button"
              onPress={() => router.push(`/my-listings/${item.id}`)}>
              <Image source={item.media?.find((media: any) => media.kind === 'photo')?.url}
                style={{ width: CARD_W, height: CARD_W * 0.65, borderRadius: 12, backgroundColor: mock.track }} contentFit="cover" />
              <T v="caption" numberOfLines={1} style={{ marginTop: 7 }}>{item.address || item.title}</T>
              <T v="subheading" weight={600}>{money(item.price, item.currency)}</T>
            </Pressable>} />
        </View> : null}

        {home.isLoading ? <HomeSkeleton /> : home.error ? <ErrorState error={home.error} onRetry={home.refetch} /> : null}

        {(() => {
          // Порядок как в примере (Figma «Корректировки»): новые предложения → видеообзоры (без изменений) →
          // карточка дня → новостройки → воскресная доска → максимальная скидка → личный риелтор → задания.
          const blocks: any[] = home.data?.blocks || [];
          const by = (type: string, code?: string) => blocks.find((b) => b.type === type && (!code || b.code === code));
          const fresh = by('listings');
          const reels = by('reels');
          const complexes = by('complexes');
          const deals = by('deals');
          const realtor = by('banner', 'realtor');
          const quests = by('banner', 'quests');
          const featured = complexes?.items?.[0];
          const featuredListing = !featured ? fresh?.items?.[4] ?? fresh?.items?.[0] : null;
          return <>
            {fresh?.items?.length ? <View style={st.section}>
              <BlockTitle title="Новые предложения" action="Все" onAction={() => go({ sort: 'new' })} />
              <ListingGrid items={fresh.items} />
            </View> : null}

            {reels ? (
              <View style={st.section}>
                <BlockTitle title={reels.title} action="Все" onAction={() => router.push('/reels')} />
                <FlatList
                  data={reels.items}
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
            ) : null}

            {featured ? <View style={st.section}>
              <EditorialCard kicker="Новое предложение" title={featured.name}
                subtitle={featured.developer ? `Новые квартиры от ${typeof featured.developer === 'string' ? featured.developer : featured.developer?.name}` : featured.address}
                image={featured.cover_url}
                chips={[featured.district_name && `${featured.district_name} р-н`, featured.deadline, featured.price_m2_from && `от ${num(featured.price_m2_from)} $/м²`]}
                onPress={() => router.push(`/complex/${featured.id}`)} />
            </View> : featuredListing ? <View style={st.section}>
              <EditorialCard kicker="Новое предложение" title={featuredListing.title || money(featuredListing.price, featuredListing.currency)}
                subtitle={featuredListing.address} image={featuredListing.photos?.[0]}
                chips={[money(featuredListing.price, featuredListing.currency), featuredListing.district_name, featuredListing.area && `${num(featuredListing.area)} м²`]}
                onPress={() => router.push(`/listing/${featuredListing.id}`)} />
            </View> : null}

            {complexes?.items?.length ? <View style={st.section}>
              <BlockTitle title={complexes.title} action="Все" onAction={() => go({ category: 'new_building' })} />
              <ComplexCarousel items={complexes.items} />
            </View> : null}

            <View style={st.section}>
              <BoardCard onPress={() => go({ deal: undefined, published_since: '7', sort: 'new' })} />
            </View>

            {deals?.items?.length ? <View style={st.section}>
              <DealsCard kicker={deals.kicker} title={deals.title} items={deals.items} />
            </View> : null}

            {realtor ? <View style={st.section}>
              <FeatureRow title="Личный риелтор" subtitle={realtor.subtitle} image={require('../../assets/home-shortcuts/realtor.png')}
                onPress={() => requireAuth(() => router.push('/realtor-request'), 'Войдите, чтобы подобрать риелтора')} />
            </View> : null}

            {quests ? (
              <Pressable onPress={() => router.push('/rewards/quests')} style={[st.banner, { backgroundColor: colors.paper }]}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <T v="heading">{quests.title}</T>
                  <T v="bodySm" style={{ marginTop: 4 }}>{quests.subtitle}</T>
                </View>
                <Gift color={colors.ember} size={32} strokeWidth={1.5} />
              </Pressable>
            ) : null}
          </>;
        })()}
      </ScrollView>
    </View>
  );
}

function HomeFeature({ title, photo, fallback, onPress, style }: {
  title: string; photo?: string; fallback: number; onPress: () => void; style: import('react-native').ViewStyle;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[st.feature, style]}>
      <Image source={fallback} style={StyleSheet.absoluteFill} contentFit="cover" />
      {photo ? <Image source={photo} recyclingKey={photo} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrimSoft }]} />
      <View style={st.featureArrow}><ArrowUpRight size={13} color={colors.paper} /></View>
      <T v="subheading" weight={600} color={colors.paper} style={st.featureTitle}>{title}</T>
    </Pressable>
  );
}

function BlockTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={[st.row, { paddingHorizontal: 20, marginBottom: 14 }]}>
      <T v="title" style={{ flex: 1 }}>{title}</T>
      {action ? (
        <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button" style={st.blockAction}>
          <T v="body" weight={500} color={mock.accent}>{action}</T>
          <ChevronRight size={17} strokeWidth={2.2} color={mock.accent} />
        </Pressable>
      ) : null}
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
  bell: { width: 31, height: 31, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: mock.accent, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 2, right: 2, width: 8, height: 8, borderRadius: 4, backgroundColor: mock.accent },
  chatBadge: { position: 'absolute', top: 0, right: 0 },
  headerIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  // «Найдите свой дом»: 24 semibold — спокойнее, но всё ещё старше заголовков секций (22).
  greeting: { paddingHorizontal: 20, marginTop: 24, marginBottom: 16, fontSize: 24, lineHeight: 29, fontWeight: '600', letterSpacing: Platform.OS === 'ios' ? 0.07 : 0 },
  blockAction: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  // Без теней (APPLE-STYLE.md): отделение — белым на тёплом фоне и тонкой линией.
  headerCircle: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth, borderColor: mock.line },
  featureGrid: { marginHorizontal: 20, height: 176, flexDirection: 'row', gap: 10 },
  feature: { justifyContent: 'flex-end', borderRadius: 24, overflow: 'hidden', backgroundColor: mock.track, padding: 14 },
  featureMain: { flex: 1 },
  featureTitle: { textShadowColor: colors.abyss, textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } },
  featureArrow: { position: 'absolute', top: 12, right: 12, width: 23, height: 23, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glass, alignItems: 'center', justifyContent: 'center' },
  shortcutRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, marginTop: 20 },
  tile: { flex: 1, minWidth: 0, minHeight: 82, justifyContent: 'space-between', borderRadius: 20, backgroundColor: colors.paper, paddingHorizontal: 8, paddingTop: 10, paddingBottom: 4, overflow: 'hidden' },
  tileLabel: { minHeight: 26, paddingHorizontal: 2 },
  tileImage: { position: 'absolute', aspectRatio: 320 / 213 },
  profileArt: { width: 104, left: -29, bottom: -10 },
  b2bArt: { width: 98, left: -27, bottom: -7 },
  realtorArt: { width: 105, left: -33, bottom: -12 },
  bricksArt: { width: 125, left: -35, bottom: -17 },
  searchBar: { minHeight: 46, borderRadius: 23, marginHorizontal: 20, marginTop: 20, borderWidth: StyleSheet.hairlineWidth, borderColor: mock.line, backgroundColor: colors.paper, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 },
  filter: { width: 29, height: 29, borderRadius: 15, borderWidth: StyleSheet.hairlineWidth, borderColor: mock.line, alignItems: 'center', justifyContent: 'center' },
  notifications: { marginTop: 20, paddingHorizontal: 20 },
  noticeIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: mock.tint, alignItems: 'center', justifyContent: 'center' },
  reel: { width: 132, height: 220, borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.carbon },
  reelShade: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.overlay, opacity: 0.6 },
  section: { marginTop: 36 },
  banner: { marginHorizontal: 20, marginTop: 36, borderRadius: 28, backgroundColor: colors.abyss, padding: 22, flexDirection: 'row', alignItems: 'center' },
  bannerBtn: { borderWidth: 1, borderColor: colors.graphite, borderRadius: radius.button, paddingHorizontal: 20, height: 48, alignItems: 'center', justifyContent: 'center' },
});
