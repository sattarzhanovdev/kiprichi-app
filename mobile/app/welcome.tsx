import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowRight, ArrowUpRight } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { get } from '@/api/client';
import { mock, MockButton } from '@/components/Mockup';
import { GridArt, HomesArt, PileArt, TagsArt } from '@/components/OnboardingArt';
import { Pressable } from '@/components/Pressable';
import { T } from '@/components/ui';
import { colors } from '@/theme/tokens';

const ARTS = [GridArt, TagsArt, PileArt, HomesArt];
const LAST = ARTS.length - 1;
const fallback = [
  { title: 'Тысячи объектов в одном месте', body: 'Квартиры, дома, участки и новостройки Бишкека и Оша' },
  { title: 'Смотрите квартиры в Reels', body: 'Короткие видео от риелторов и собственников' },
  { title: 'Получайте «кирпичи»', body: 'Бонусы за действия — тратьте на продвижение и аналитику' },
];

/** Онбординг по макету «Корректировки»: светлые экраны с живыми иллюстрациями, последний — «Добро пожаловать!». */
export default function Welcome() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const carousel = useRef<FlatList<number>>(null);
  const content = useQuery({
    queryKey: ['onboarding'],
    queryFn: () => get<{ title: string; body: string }[]>('/content/onboarding/'),
  });
  const selectCity = (login = false) => router.replace({ pathname: '/city', params: login ? { login: '1' } : {} });
  const artHeight = Math.min(400, height * 0.46);

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <FlatList ref={carousel} data={[0, 1, 2, 3]} horizontal pagingEnabled showsHorizontalScrollIndicator={false} extraData={page}
        keyExtractor={String} onMomentumScrollEnd={(event) => setPage(Math.round(event.nativeEvent.contentOffset.x / width))}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        renderItem={({ item }) => {
          const Art = ARTS[item];
          const slide = content.data?.[item] ?? fallback[item];
          return (
            <View style={{ width, paddingTop: insets.top + 58 }}>
              <Art height={artHeight} active={page === item} />
              {item === LAST ? (
                <View style={styles.copy}>
                  <T v="display" center>Добро пожаловать!</T>
                  <T v="body" center color={colors.graphite} style={{ marginTop: 8 }}>Найдите подходящее жильё и свяжитесь с автором объявления.</T>
                  <MockButton title="Зарегистрироваться" icon={ArrowUpRight} onPress={() => selectCity(true)} style={styles.register} />
                  <Pressable accessibilityRole="button" onPress={() => selectCity(true)} style={styles.login}>
                    <T v="body" color={mock.accent} weight={600}>Войти</T>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.copy}>
                  <T v="display">{slide.title}</T>
                  <T v="body" color={colors.graphite} style={{ marginTop: 10 }}>{slide.body}</T>
                </View>
              )}
            </View>
          );
        }} />
      <Pressable accessibilityRole="button" onPress={() => selectCity()} style={[styles.skip, { top: insets.top + 7 }]}>
        <T v="bodySm">Пропустить</T>
      </Pressable>
      {page !== LAST ? <View style={[styles.footer, { bottom: insets.bottom + 20 }]}>
        <View style={styles.dots}>
          {ARTS.map((_, index) => <View key={index} style={[styles.dot, index === page && styles.dotActive]} />)}
        </View>
        <Pressable accessibilityRole="button" style={styles.next}
          onPress={() => { carousel.current?.scrollToIndex({ index: page + 1 }); setPage(page + 1); }}>
          <T v="body" weight={600} color={colors.paper}>Далее</T>
          <ArrowRight size={18} color={colors.paper} strokeWidth={2.2} />
        </Pressable>
      </View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  copy: { paddingHorizontal: 24, paddingTop: 32 },
  register: { alignSelf: 'center', marginTop: 24, minHeight: 44, paddingHorizontal: 22, borderRadius: 22 },
  login: { alignSelf: 'center', padding: 12 },
  skip: { position: 'absolute', right: 14, padding: 10 },
  footer: { position: 'absolute', left: 24, right: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: mock.line },
  dotActive: { width: 26, backgroundColor: mock.accent },
  next: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, paddingHorizontal: 22, borderRadius: 24, backgroundColor: colors.ink },
});
