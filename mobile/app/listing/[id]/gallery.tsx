import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { X } from 'lucide-react-native';
import React, { useMemo, useRef, useState } from 'react';
import { Dimensions, FlatList, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { get } from '@/api/client';
import { Button, Chip, IconButton, Loader, T, tabular } from '@/components/ui';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

import { ContactSheet } from '@/components/ListingSheets';

const { width: W, height: H } = Dimensions.get('window');

function Video({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => { p.loop = true; });
  return <VideoView player={player} style={{ width: W, height: H * 0.6 }} nativeControls contentFit="contain" />;
}

/** C-11: полноэкранный просмотр — фото, видео, планировки; pinch-zoom через ScrollView. */
export default function Gallery() {
  const { id, index } = useLocalSearchParams<{ id: string; index?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const q = useQuery({ queryKey: ['listing', id], queryFn: () => get(`/catalog/listings/${id}/`) });
  const [tab, setTab] = useState<'photo' | 'video' | 'plan'>('photo');
  const [page, setPage] = useState(Number(index || 0));
  const [contact, setContact] = useState<null | 'call'>(null);
  const ref = useRef<FlatList>(null);
  const all = q.data?.media || [];
  const items = useMemo(() => all.filter((m: any) => m.kind === tab), [all, tab]);
  const startTab = all[Number(index || 0)]?.kind;
  React.useEffect(() => { if (startTab && startTab !== 'photo') setTab(startTab); }, [startTab]);
  const initial = Math.max(0, items.findIndex((m: any) => m.id === all[Number(index || 0)]?.id));

  return (
    <View style={{ flex: 1, backgroundColor: colors.abyss, paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, height: 56 }}>
        <T v="body" color={colors.paper} style={tabular}>{items.length ? `${page + 1} / ${items.length}` : ''}</T>
        <View style={{ flex: 1 }} />
        <IconButton label="Закрыть" onPress={() => router.back()}><X color={colors.paper} size={26} /></IconButton>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 8 }}>
        {(['photo', 'video', 'plan'] as const).filter((k) => all.some((m: any) => m.kind === k)).map((k) => (
          <Chip key={k} label={{ photo: 'Фото', video: 'Видео', plan: 'Планировка' }[k]} selected={tab === k} onPress={() => { setTab(k); setPage(0); }} />
        ))}
      </View>
      {q.isLoading ? <Loader /> : null}
      <FlatList
        ref={ref}
        key={tab}
        data={items}
        horizontal
        pagingEnabled
        initialScrollIndex={tab === startTab ? initial : 0}
        getItemLayout={(_, i) => ({ length: W, offset: W * i, index: i })}
        showsHorizontalScrollIndicator={false}
        keyExtractor={(m: any) => m.id}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / W))}
        renderItem={({ item }) => (
          <View style={{ width: W, justifyContent: 'center' }}>
            {item.kind === 'video' ? <Video uri={item.url} /> : (
              <ScrollView maximumZoomScale={4} minimumZoomScale={1} centerContent showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false}>
                <Image source={{ uri: item.url }} style={{ width: W, height: H * 0.7, backgroundColor: item.kind === 'plan' ? colors.paper : 'transparent' }} contentFit="contain" />
              </ScrollView>
            )}
          </View>
        )}
      />
      <View style={{ padding: 16, paddingBottom: insets.bottom + 16 }}>
        <Button title="Связаться" onPress={() => useSession.getState().requireAuth(() => setContact('call'))} />
      </View>
      {q.data ? <ContactSheet listing={q.data} mode={contact} onClose={() => setContact(null)} /> : null}
    </View>
  );
}
