import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Gift, Play, Search } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { Dimensions, FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { get } from '@/api/client';
import { Button, T } from '@/components/ui';
import { colors } from '@/theme/tokens';

const W = Dimensions.get('window').width;
const ICONS: Record<string, any> = { search: Search, play: Play, gift: Gift };
const FALLBACK = [
  { code: 'a', title: 'Тысячи объектов в одном месте', body: 'Квартиры, дома и новостройки', payload: { icon: 'search' } },
  { code: 'b', title: 'Смотрите квартиры в Reels', body: 'Короткие видео от риелторов', payload: { icon: 'play' } },
  { code: 'c', title: 'Получайте «кирпичи»', body: 'Бонусы за действия', payload: { icon: 'gift' } },
];

/** AUTH-02: онбординг, 3 слайда из контент-конфигурации. */
export default function Welcome() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const ref = useRef<FlatList>(null);
  const q = useQuery({ queryKey: ['onboarding'], queryFn: () => get('/content/onboarding/') });
  const slides = q.data?.length ? q.data : FALLBACK;
  const next = () => (i < slides.length - 1 ? ref.current?.scrollToIndex({ index: i + 1 }) : router.replace('/city'));
  return (
    <View style={{ flex: 1, backgroundColor: colors.paper, paddingTop: insets.top, paddingBottom: insets.bottom + 16 }}>
      <View style={{ alignItems: 'flex-end', paddingHorizontal: 16, height: 44, justifyContent: 'center' }}>
        <Button title="Пропустить" variant="ghost" onPress={() => router.replace('/city')} />
      </View>
      <FlatList
        ref={ref}
        data={slides}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(s: any) => s.code}
        onMomentumScrollEnd={(e) => setI(Math.round(e.nativeEvent.contentOffset.x / W))}
        renderItem={({ item }: any) => {
          const Icon = ICONS[item.payload?.icon] || Search;
          return (
            <View style={{ width: W, padding: 24, justifyContent: 'center' }}>
              <View style={{ width: 96, height: 96, borderRadius: 24, backgroundColor: colors.fog, alignItems: 'center', justifyContent: 'center', marginBottom: 32 }}>
                <Icon color={colors.ember} size={44} strokeWidth={1.5} />
              </View>
              <T v="display">{item.title}</T>
              <T v="body" color={colors.graphite} style={{ marginTop: 12 }}>{item.body}</T>
            </View>
          );
        }}
      />
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 24, marginBottom: 24 }}>
        {slides.map((_: any, k: number) => (
          <View key={k} style={{ height: 4, flex: k === i ? 2 : 1, borderRadius: 2, backgroundColor: k === i ? colors.ember : colors.fog }} />
        ))}
      </View>
      <View style={{ paddingHorizontal: 16 }}>
        <Button title={i < slides.length - 1 ? 'Далее' : 'Начать'} onPress={next} />
      </View>
    </View>
  );
}
