import { useEvent } from 'expo';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useVideoPlayer, VideoPlayer, VideoView } from 'expo-video';
import { LinearGradient } from 'expo-linear-gradient';
import { Bookmark, Ellipsis, Flag, Heart, MessageCircle, Play, Send, Volume2, VolumeX } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Dimensions, FlatList, GestureResponderEvent, Platform, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { del, get, post } from '@/api/client';
import { CommentsSheet } from '@/components/Comments';
import { ComplaintSheet } from '@/components/ListingSheets';
import { Avatar, Button, ListRow, Loader, Sheet, T, tabular, toast } from '@/components/ui';
import { track } from '@/lib/analytics';
import { money } from '@/lib/format';
import { useFavorite } from '@/lib/hooks';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';
import { Pressable } from "@/components/Pressable";

const { width: W } = Dimensions.get('window');
const REEL_VIEWABILITY = { itemVisiblePercentThreshold: 70 };
const TABS = [
  { key: 'for_you', label: 'Для вас' },
  { key: 'nearby', label: 'Рядом' },
];

/** C-20: лента Reels — вертикальная, автоплей видимого, предзагрузка следующих, события досмотра. */
export default function Reels() {
  const insets = useSafeAreaInsets();
  const { start } = useLocalSearchParams<{ start?: string }>();
  const { cityId } = useSession();
  const [tab, setTab] = useState('for_you');
  const [muted, setMuted] = useState(false);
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
  const toggleMute = useCallback(() => setMuted((value) => !value), []);
  const onViewable = useCallback(({ viewableItems }: { viewableItems: any[] }) => {
    if (viewableItems[0]?.index != null) setActive(viewableItems[0].index);
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: colors.abyss }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {q.isLoading || !height ? (
        <View style={st.center}><Loader /></View>
      ) : q.isError ? (
        <View style={st.center}>
          <T v="heading" center color={colors.paper}>Не удалось загрузить видео</T>
          <T v="bodySm" center color={colors.mist} style={{ marginTop: 8, marginBottom: 20 }}>Проверьте соединение и попробуйте снова</T>
          <Button title="Повторить" small onPress={() => q.refetch()} />
        </View>
      ) : items.length === 0 ? (
        <View style={st.center}>
          <T v="heading" center color={colors.paper}>Пока нет видео</T>
          <T v="bodySm" center color={colors.mist} style={{ marginTop: 8, marginBottom: 20 }}>Опубликованные Reels появятся здесь</T>
          <Button title="Обновить" small onPress={() => q.refetch()} />
        </View>
      ) : (
        <FlatList
          key={`${tab}:${cityId}:${start ?? ''}`}
          data={items}
          keyExtractor={(r: any) => r.id}
          pagingEnabled
          decelerationRate="fast"
          disableIntervalMomentum
          removeClippedSubviews={false}
          showsVerticalScrollIndicator={false}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={REEL_VIEWABILITY}
          onEndReached={() => q.hasNextPage && q.fetchNextPage()}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          getItemLayout={(_, i) => ({ length: height, offset: height * i, index: i })}
          renderItem={({ item, index }) => <ReelItem reel={item} height={height} active={focused && index === active} preload={focused && (index === active || index === active + 1)} muted={muted} onToggleMute={toggleMute} />}
        />
      )}
      <View style={[st.tabs, { top: insets.top + 8 }]}>
        {TABS.map((t) => (
          <Pressable key={t.key} onPress={() => { if (tab !== t.key) { setActive(0); setTab(t.key); } }} hitSlop={8}>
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

function ReelItem({ reel, height, active, preload, muted, onToggleMute }: {
  reel: any; height: number; active: boolean; preload: boolean; muted: boolean; onToggleMute: () => void;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { requireAuth } = useSession();
  const fav = useFavorite(reel.listing?.id || '', reel.is_saved);
  const [complaint, setComplaint] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [comments, setComments] = useState<number>(reel.comments_count || 0);
  const [liked, setLiked] = useState<boolean>(!!reel.is_liked);
  const [likes, setLikes] = useState<number>(reel.likes || 0);
  const [pop] = useState(() => new Animated.Value(1));
  const [paused, setPaused] = useState(false);
  const [captionOpen, setCaptionOpen] = useState(false);
  const captionExpanded = active && captionOpen;
  const [heartPoint, setHeartPoint] = useState<{ x: number; y: number } | null>(null);
  const [heartMotion] = useState(() => new Animated.Value(0));
  const VolumeIcon = muted ? VolumeX : Volume2;
  const pendingTap = useRef<ReturnType<typeof setTimeout> | null>(null);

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
  useEffect(() => () => {
    if (pendingTap.current !== null) clearTimeout(pendingTap.current);
    pendingTap.current = null;
  }, [active]);

  useEffect(() => {
    if (!heartPoint || !active) return;
    heartMotion.setValue(0);
    const animation = Animated.timing(heartMotion, { toValue: 1, duration: 530, useNativeDriver: true });
    animation.start(({ finished }) => { if (finished) setHeartPoint(null); });
    return () => animation.stop();
  }, [active, heartMotion, heartPoint]);

  const onMediaTap = ({ nativeEvent }: GestureResponderEvent) => {
    if (!active) return;
    if (pendingTap.current !== null) {
      clearTimeout(pendingTap.current);
      pendingTap.current = null;
      heartMotion.setValue(0);
      setHeartPoint({ x: nativeEvent.locationX, y: nativeEvent.locationY });
      toggleLike(true);
      return;
    }
    pendingTap.current = setTimeout(() => {
      pendingTap.current = null;
      if (reel.kind === 'video') setPaused((value) => !value);
    }, 250);
  };
  const sent = useRef<Set<number>>(new Set());
  const trackProgress = useCallback((progress: number) => {
    for (const milestone of [25, 50, 75, 100]) {
      if (progress < milestone || sent.current.has(milestone)) continue;
      sent.current.add(milestone);
      track(`reels_view_${milestone}`, reel.id);
    }
  }, [reel.id]);
  const [scale] = useState(() => new Animated.Value(1));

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

  // «Связаться», а не «Подписаться»: подписка и остальное — уже в чате (макет «Корректировки»).
  const contact = () => requireAuth(async () => {
    track('reels_contact', reel.id);
    if (!reel.listing) {
      if (reel.author.pro_id) router.push(`/pro/${reel.author.pro_id}`);
      return;
    }
    try {
      const conversation = await post<{ id: string }>(`/catalog/listings/${reel.listing.id}/chat/`, { reel: reel.id });
      router.push({ pathname: '/messages/[id]', params: { id: conversation.id } });
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Не удалось открыть чат');
    }
  }, 'Войдите, чтобы связаться с автором');

  const share = () => Share.share({ message: `${reel.caption}\nhttps://kirpichi.kg/reels/${reel.id}` });
  // Жалоба открывается после закрытия меню: iOS не показывает две шторки одновременно.
  const report = () => {
    setMoreOpen(false);
    setTimeout(() => requireAuth(() => setComplaint(true)), 350);
  };

  const toCard = () => {
    event('to_card');
    track('reels_to_card', reel.id);
    router.push({ pathname: '/listing/[id]', params: { id: reel.listing.id, reel: reel.id } });
  };

  return (
    <View style={{ height, width: W, backgroundColor: colors.abyss }}>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale }] }]}>
        <Image source={reel.poster_url} recyclingKey={reel.id} style={StyleSheet.absoluteFill} contentFit="cover" />
      </Animated.View>
      {reel.kind === 'video' && reel.video_url && preload ? (
        <ReelVideo uri={reel.video_url} visible={active} playing={active && !paused} muted={muted} onProgress={trackProgress} />
      ) : null}
      {/* Мягкие градиенты: сверху — под вкладки, снизу — под подпись. Центр кадра остаётся чистым. */}
      <LinearGradient pointerEvents="none" colors={[colors.overlay, 'transparent']} style={[st.grad, { top: 0, height: insets.top + 90 }]} />
      <LinearGradient pointerEvents="none" colors={['transparent', colors.scrimSoft, colors.scrimStrong]} locations={[0, 0.45, 1]} style={[st.grad, { bottom: 0, height: Math.round(height * 0.38) }]} />
      {captionExpanded ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} /> : null}
      <Pressable feedback="none" style={StyleSheet.absoluteFill} onPress={onMediaTap} accessibilityRole="button"
        accessibilityLabel={reel.kind === 'video' ? (paused ? 'Продолжить видео' : 'Поставить видео на паузу') : 'Нравится'}
        accessibilityHint="Двойное касание — лайк">
        {active && paused && reel.kind === 'video' ? <View style={st.pauseOverlay} pointerEvents="none">
          <View style={st.playIcon}><Play size={30} color={colors.paper} fill={colors.paper} /></View>
        </View> : null}
      </Pressable>
      {active && heartPoint ? (
        <Animated.View pointerEvents="none" aria-hidden
          style={[st.tapHeart, {
            left: heartPoint.x - 28, top: heartPoint.y - 28,
            opacity: heartMotion.interpolate({ inputRange: [0, 0.18, 0.65, 1], outputRange: [0, 1, 1, 0] }),
            transform: [{ scale: heartMotion.interpolate({ inputRange: [0, 0.3, 0.58, 1], outputRange: [0.45, 1.2, 1, 0.88] }) }],
          }]}>
          <Heart size={56} color={colors.paper} fill={colors.ember} strokeWidth={1.2} />
        </Animated.View>
      ) : null}
      {reel.kind === 'video' ? <Pressable onPress={onToggleMute} hitSlop={8} style={[st.volume, { top: insets.top + 2 }]}
        accessibilityRole="button" accessibilityLabel={muted ? 'Включить звук' : 'Выключить звук'}>
        <VolumeIcon color={colors.paper} size={24} strokeWidth={1.75} />
      </Pressable> : null}
      {/* Колонка действий по макету: лайк, комментарии, сохранить, отправить, ещё */}
      <View style={[st.side, { bottom: 32 }]}>
        <Pressable onPress={() => toggleLike()} style={st.sideBtn} accessibilityRole="button" accessibilityLabel={liked ? 'Убрать лайк с ролика' : 'Лайкнуть ролик'}>
          <Animated.View style={{ transform: [{ scale: pop }] }}>
            <Heart color={liked ? colors.ember : colors.paper} fill={liked ? colors.ember : 'transparent'} size={30} strokeWidth={1.75} />
          </Animated.View>
          <T v="caption" weight={600} color={colors.paper} style={st.shadowText}>{likes}</T>
        </Pressable>
        <Pressable onPress={() => setCommentsOpen(true)} style={st.sideBtn} accessibilityRole="button" accessibilityLabel={`Комментарии: ${comments}`}>
          <MessageCircle color={colors.paper} size={29} strokeWidth={1.75} />
          <T v="caption" weight={600} color={colors.paper} style={st.shadowText}>{comments}</T>
        </Pressable>
        {reel.listing ? (
          <Pressable onPress={fav.toggle} style={st.sideBtn} accessibilityRole="button" accessibilityLabel={fav.active ? 'Убрать объект из избранного' : 'Сохранить объект в избранное'}>
            <Bookmark color={colors.paper} fill={fav.active ? colors.paper : 'transparent'} size={27} strokeWidth={1.75} />
          </Pressable>
        ) : null}
        <Pressable onPress={share} style={st.sideBtn} accessibilityRole="button" accessibilityLabel="Поделиться">
          <Send color={colors.paper} size={26} strokeWidth={1.75} />
        </Pressable>
        <Pressable onPress={() => setMoreOpen(true)} style={st.sideBtn} accessibilityRole="button" accessibilityLabel="Ещё">
          <Ellipsis color={colors.paper} size={26} strokeWidth={1.75} />
        </Pressable>
      </View>
      <View style={{ position: 'absolute', left: 16, right: 80, bottom: 24 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
          <Pressable onPress={() => reel.author.pro_id && router.push(`/pro/${reel.author.pro_id}`)} style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }}>
            <Avatar name={reel.author.name} initials={reel.author.initials} uri={reel.author.photo} size={40} />
            <View style={{ marginLeft: 10, flexShrink: 1 }}>
              <T v="body" weight={600} color={colors.paper} numberOfLines={1} style={st.shadowText}>{reel.author.name}</T>
              <T v="caption" color={colors.mist} numberOfLines={1}>{reel.author.subtitle}</T>
            </View>
          </Pressable>
          {reel.listing || reel.author.pro_id ? (
            <Pressable onPress={contact} style={st.contact} accessibilityRole="button" accessibilityLabel={`Связаться с ${reel.author.name}`}>
              <T v="caption" weight={600} color={colors.paper}>Связаться</T>
            </Pressable>
          ) : null}
        </View>
        {reel.listing ? <T v="heading" color={colors.paper} style={tabular}>{money(reel.listing.price, reel.listing.currency)}</T> : null}
        {reel.caption ? <ReelCaption text={reel.caption} expanded={captionExpanded} onToggle={() => setCaptionOpen(!captionExpanded)} /> : null}
        {reel.listing ? <Button title="Подробнее об объекте" small style={{ marginTop: 12, height: 44 }} onPress={toCard} /> : null}
      </View>
      <CommentsSheet target={{ kind: 'reel', id: reel.id }} visible={commentsOpen} onClose={() => setCommentsOpen(false)} onCount={setComments} />
      <Sheet visible={moreOpen} onClose={() => setMoreOpen(false)}>
        <ListRow title="Пожаловаться" danger chevron={false} left={<Flag color={colors.danger} size={22} strokeWidth={1.75} />} onPress={report} />
      </Sheet>
      <ComplaintSheet visible={complaint} onClose={() => setComplaint(false)} targetType="reel" targetId={reel.id} />
      <View style={{ height: insets.top }} />
    </View>
  );
}

/** Подпись: две строки и «ещё»; по касанию раскрывается целиком. Невидимая копия меряет, есть ли что раскрывать. */
function ReelCaption({ text, expanded, onToggle }: { text: string; expanded: boolean; onToggle: () => void }) {
  const [long, setLong] = useState(false);
  return (
    <Pressable feedback="none" disabled={!long} onPress={onToggle} hitSlop={8} style={{ marginTop: 4 }}
      accessibilityRole="button" accessibilityLabel={text} accessibilityState={{ expanded }}>
      <View pointerEvents="none" aria-hidden style={st.captionMeasure}>
        <T v="bodySm" onTextLayout={(e) => setLong(e.nativeEvent.lines.length > 2)}>{text}</T>
      </View>
      <T v="bodySm" color={colors.paper} numberOfLines={expanded ? undefined : 2} style={st.shadowText}>{text}</T>
      {long ? <T v="bodySm" weight={600} color={colors.paper} style={[st.shadowText, { marginTop: 4 }]}>{expanded ? 'Свернуть' : 'ещё'}</T> : null}
    </Pressable>
  );
}

function setPlayerMuted(player: VideoPlayer, muted: boolean) {
  player.muted = muted;
}

function ReelVideo({ uri, visible, playing, muted, onProgress }: {
  uri: string; visible: boolean; playing: boolean; muted: boolean; onProgress: (pct: number) => void;
}) {
  const source = useMemo(() => ({ uri, useCaching: true }), [uri]);
  const player = useVideoPlayer(source, (p) => {
    p.loop = true;
    p.muted = muted;
    p.timeUpdateEventInterval = 1;
    if (Platform.OS === 'android') {
      p.bufferOptions = { preferredForwardBufferDuration: 5, minBufferForPlayback: 0.6 };
    }
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (!playing || (status !== 'loading' && status !== 'idle')) return;
    const timer = setTimeout(() => setWaiting(true), 350);
    return () => { clearTimeout(timer); setWaiting(false); };
  }, [playing, status]);
  useEffect(() => {
    if (playing) player.play(); else player.pause();
  }, [playing, player]);
  useEffect(() => { setPlayerMuted(player, muted); }, [muted, player]);
  useEffect(() => {
    if (!visible) return;
    const sub = player.addListener('timeUpdate', (e: any) => {
      if (player.duration) onProgress((e.currentTime / player.duration) * 100);
    });
    return () => sub.remove();
  }, [player, onProgress, visible]);
  return visible ? (
    <>
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} useExoShutter={false} />
      {waiting ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, st.center]}>
          <ActivityIndicator color={colors.paper} accessibilityLabel="Загружаем видео" />
        </View>
      ) : null}
    </>
  ) : null;
}

const st = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  tabs: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 24 },
  tapHeart: { position: 'absolute', width: 56, height: 56 },
  pauseOverlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  playIcon: { width: 66, height: 66, borderRadius: 33, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center' },
  grad: { position: 'absolute', left: 0, right: 0 },
  shadowText: { textShadowColor: colors.overlay, textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } },
  captionMeasure: { position: 'absolute', left: 0, right: 0, top: 0, opacity: 0 },
  side: { position: 'absolute', right: 12, alignItems: 'center', gap: 20 },
  volume: { position: 'absolute', right: 12, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  sideBtn: { alignItems: 'center', gap: 4, width: 64 },
  contact: { marginLeft: 12, height: 30, paddingHorizontal: 14, borderRadius: 15, borderWidth: 1, borderColor: colors.glass, alignItems: 'center', justifyContent: 'center' },
});
