import { useInfiniteQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { LinearGradient } from 'expo-linear-gradient';
import { Bookmark, Flag, Heart, Share as ShareIcon } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, FlatList, Pressable, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { del, get, post } from '@/api/client';
import { ComplaintSheet } from '@/components/ListingSheets';
import { Avatar, Button, EmptyState, Loader, T, tabular } from '@/components/ui';
import { track } from '@/lib/analytics';
import { money } from '@/lib/format';
import { useFavorite } from '@/lib/hooks';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

const { width: W } = Dimensions.get('window');
const TABS = [
  { key: 'for_you', label: 'Для вас' },
  { key: 'nearby', label: 'Рядом' },
  { key: 'new_buildings', label: 'Новостройки' },
];

/** C-20: лента Reels — вертикальная, автоплей видимого, предзагрузка следующих, события досмотра. */
export default function Reels() {
  const insets = useSafeAreaInsets();
  const { start } = useLocalSearchParams<{ start?: string }>();
  const { cityId } = useSession();
  const [tab, setTab] = useState('for_you');
  const [height, setHeight] = useState(0);
  const [active, setActive] = useState(0);
  const focused = useIsFocusedSafe();
  const q = useInfiniteQuery({
    queryKey: ['reels', tab, cityId, start],
    queryFn: ({ pageParam }) => get('/reels/feed/', { tab, city: cityId, cursor: pageParam, start }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (l: any) => l.next || undefined,
  });
  const items = q.data?.pages.flatMap((p: any) => p.results) ?? [];
  const onViewable = useRef(({ viewableItems }: { viewableItems: any[] }) => {
    if (viewableItems[0]?.index != null) setActive(viewableItems[0].index);
  }).current;

  return (
    <View style={{ flex: 1, backgroundColor: colors.abyss }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {q.isLoading || !height ? <Loader /> : items.length === 0 ? (
        <EmptyState title="Пока нет видео" text="Загляните позже" />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(r: any) => r.id}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={{ itemVisiblePercentThreshold: 70 }}
          onEndReached={() => q.hasNextPage && q.fetchNextPage()}
          windowSize={3}
          getItemLayout={(_, i) => ({ length: height, offset: height * i, index: i })}
          renderItem={({ item, index }) => <ReelItem reel={item} height={height} active={focused && index === active} preload={Math.abs(index - active) <= 2} />}
        />
      )}
      <View style={[st.tabs, { top: insets.top + 8 }]}>
        {TABS.map((t) => (
          <Pressable key={t.key} onPress={() => setTab(t.key)} hitSlop={8}>
            <T v="subheading" weight={600} color={tab === t.key ? colors.paper : colors.steel}>{t.label}</T>
            {tab === t.key ? <View style={{ height: 2, backgroundColor: colors.ember, marginTop: 4 }} /> : null}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function useIsFocusedSafe() {
  try {
    return useIsFocused();
  } catch {
    return true;
  }
}

function ReelItem({ reel, height, active, preload }: { reel: any; height: number; active: boolean; preload: boolean }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { requireAuth } = useSession();
  const fav = useFavorite(reel.listing?.id || '', reel.is_saved);
  const [complaint, setComplaint] = useState(false);
  const [liked, setLiked] = useState<boolean>(!!reel.is_liked);
  const [likes, setLikes] = useState<number>(reel.likes || 0);
  const pop = useRef(new Animated.Value(1)).current;
  const lastTap = useRef(0);

  // Лайк: оптимистично, с откатом при ошибке; гостю — шторка входа
  const toggleLike = (force?: boolean) => requireAuth(async () => {
    const next = force ?? !liked;
    if (next === liked) return;
    setLiked(next);
    setLikes((n) => n + (next ? 1 : -1));
    if (next) Animated.sequence([
      Animated.spring(pop, { toValue: 1.35, useNativeDriver: true, speed: 40 }),
      Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 20 }),
    ]).start();
    try {
      const r = next ? await post(`/reels/${reel.id}/like/`, {}, { b2c: true }) : await del(`/reels/${reel.id}/like/`, undefined, { b2c: true });
      setLikes(r.likes);
    } catch {
      setLiked(!next);
      setLikes((n) => n + (next ? -1 : 1));
    }
  }, 'Войдите, чтобы ставить лайки');
  const onDoubleTap = () => {
    const now = Date.now();
    if (now - lastTap.current < 280) toggleLike(true);
    lastTap.current = now;
  };
  const sent = useRef<Set<number>>(new Set());
  const scale = useRef(new Animated.Value(1)).current;

  const event = useCallback((kind: string, pct?: number) => {
    post(`/reels/${reel.id}/events/`, { kind, pct }, { b2c: true }).catch(() => {});
  }, [reel.id]);

  // Фото-reels: плавный Ken Burns + «досмотр» по таймеру
  useEffect(() => {
    if (!active) return;
    event('view');
    if (reel.kind === 'video') return;
    scale.setValue(1);
    Animated.timing(scale, { toValue: 1.12, duration: 8000, useNativeDriver: true }).start();
    const timers = [25, 50, 75, 100].map((p) => setTimeout(() => {
      if (!sent.current.has(p)) { sent.current.add(p); track(`reels_view_${p}`, reel.id); }
    }, p * 80));
    return () => timers.forEach(clearTimeout);
  }, [active, event, reel.id, reel.kind, scale]);

  const toCard = () => {
    event('to_card');
    track('reels_to_card', reel.id);
    router.push(`/listing/${reel.listing.id}`);
  };

  return (
    <View style={{ height, width: W, backgroundColor: colors.abyss }}>
      {reel.kind === 'video' && preload ? (
        <ReelVideo uri={reel.video_url} active={active} onProgress={(p) => {
          for (const m of [25, 50, 75, 100]) if (p >= m && !sent.current.has(m)) { sent.current.add(m); track(`reels_view_${m}`, reel.id); }
        }} />
      ) : (
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale }] }]}>
          <Image source={{ uri: reel.poster_url }} style={StyleSheet.absoluteFill} contentFit="cover" />
        </Animated.View>
      )}
      {/* Мягкие градиенты: сверху — под вкладки, снизу — под подпись. Центр кадра остаётся чистым. */}
      <LinearGradient pointerEvents="none" colors={[colors.overlay, 'transparent']} style={[st.grad, { top: 0, height: insets.top + 90 }]} />
      <LinearGradient pointerEvents="none" colors={['transparent', colors.scrimSoft, colors.scrimStrong]} locations={[0, 0.45, 1]} style={[st.grad, { bottom: 0, height: Math.round(height * 0.38) }]} />
      <Pressable style={StyleSheet.absoluteFill} onPress={onDoubleTap} accessibilityLabel="Двойное касание — лайк" />
      <View style={[st.side, { bottom: 140 }]}>
        <Pressable onPress={() => toggleLike()} style={st.sideBtn} accessibilityLabel={liked ? 'Убрать лайк' : 'Нравится'}>
          <Animated.View style={{ transform: [{ scale: pop }] }}>
            <Heart color={liked ? colors.ember : colors.paper} fill={liked ? colors.ember : 'transparent'} size={32} strokeWidth={1.75} />
          </Animated.View>
          <T v="caption" weight={600} color={colors.paper} style={st.shadowText}>{likes}</T>
        </Pressable>
        {reel.listing ? (
          <Pressable onPress={fav.toggle} style={st.sideBtn} accessibilityLabel={fav.active ? 'Убрать объект из избранного' : 'Сохранить объект в избранное'}>
            <Bookmark color={colors.paper} fill={fav.active ? colors.paper : 'transparent'} size={28} strokeWidth={1.75} />
            <T v="caption" weight={600} color={colors.paper} style={st.shadowText}>{fav.active ? 'В избранном' : 'Сохранить'}</T>
          </Pressable>
        ) : null}
        <Pressable onPress={() => Share.share({ message: `${reel.caption}\nhttps://kirpichi.kg/reels/${reel.id}` })} style={st.sideBtn} accessibilityLabel="Поделиться">
          <ShareIcon color={colors.paper} size={28} strokeWidth={1.75} />
        </Pressable>
        <Pressable onPress={() => requireAuth(() => setComplaint(true))} style={st.sideBtn} accessibilityLabel="Пожаловаться">
          <Flag color={colors.paper} size={26} strokeWidth={1.75} />
        </Pressable>
      </View>
      <View style={{ position: 'absolute', left: 16, right: 80, bottom: 24 }}>
        <Pressable onPress={() => reel.author.pro_id && router.push(`/pro/${reel.author.pro_id}`)} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
          <Avatar name={reel.author.name} initials={reel.author.initials} uri={reel.author.photo} size={40} />
          <View style={{ marginLeft: 10 }}>
            <T v="body" weight={600} color={colors.paper} style={st.shadowText}>{reel.author.name}</T>
            <T v="caption" color={colors.mist}>{reel.author.subtitle}</T>
          </View>
        </Pressable>
        {reel.listing ? <T v="heading" color={colors.paper} style={tabular}>{money(reel.listing.price, reel.listing.currency)}</T> : null}
        <T v="bodySm" color={colors.paper} numberOfLines={2} style={[st.shadowText, { marginTop: 4 }]}>{reel.caption}</T>
        {reel.listing ? <Button title="Подробнее об объекте" small style={{ marginTop: 12, height: 44 }} onPress={toCard} /> : null}
      </View>
      <ComplaintSheet visible={complaint} onClose={() => setComplaint(false)} targetType="reel" targetId={reel.id} />
      <View style={{ height: insets.top }} />
    </View>
  );
}

function ReelVideo({ uri, active, onProgress }: { uri: string; active: boolean; onProgress: (pct: number) => void }) {
  const player = useVideoPlayer(uri, (p) => { p.loop = true; p.muted = false; p.timeUpdateEventInterval = 1; });
  useEffect(() => {
    if (active) player.play(); else player.pause();
  }, [active, player]);
  useEffect(() => {
    const sub = player.addListener('timeUpdate', (e: any) => {
      if (player.duration) onProgress((e.currentTime / player.duration) * 100);
    });
    return () => sub.remove();
  }, [player, onProgress]);
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />;
}

const st = StyleSheet.create({
  tabs: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 24 },
  grad: { position: 'absolute', left: 0, right: 0 },
  shadowText: { textShadowColor: colors.overlay, textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } },
  side: { position: 'absolute', right: 12, alignItems: 'center', gap: 20 },
  sideBtn: { alignItems: 'center', gap: 4, width: 64 },
});
