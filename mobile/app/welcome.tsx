import { ArrowUpRight } from 'lucide-react-native';
import { useQuery } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useRef, useState } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { get } from '@/api/client';
import { mock, MockButton, MockIllustration } from '@/components/Mockup';
import { T } from '@/components/ui';
import { colors } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

const fallback = [
  { title: 'Найдите недвижимость для себя', body: 'Квартиры, дома и новостройки Кыргызстана.' },
  { title: 'Посмотрите объект ближе', body: 'Смотрите видеообзоры и задавайте вопросы продавцам.' },
];

/** Фотослайды и экран входа из старых макетов. */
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

  return (
    <View style={styles.screen}>
      <StatusBar style={page === 2 ? 'dark' : 'light'} />
      <FlatList ref={carousel} data={[0, 1, 2]} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
        keyExtractor={String} onMomentumScrollEnd={(event) => setPage(Math.round(event.nativeEvent.contentOffset.x / width))}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        renderItem={({ item }) => {
          const slide = content.data?.[item] ?? fallback[item];
          return item === 2 ? (
            <View style={{ width, minHeight: height, paddingTop: insets.top + 23 }}>
              <MockIllustration asset="homes" crop={[0, 62, 365, 337]} style={{ height: width * 0.91 }} />
              <View style={styles.welcomeCopy}>
                <T v="title" center>Добро пожаловать!</T>
                <T v="bodySm" center style={{ marginTop: 5 }}>Найдите подходящее жильё и свяжитесь с автором объявления.</T>
                <MockButton title="Зарегистрироваться" icon={ArrowUpRight} onPress={() => selectCity(true)} style={{ alignSelf: 'center', marginTop: 24 }} />
                <Pressable accessibilityRole="button" onPress={() => selectCity(true)} style={styles.login}>
                  <T v="bodySm" color={mock.accent} weight={600}>Войти</T>
                </Pressable>
              </View>
            </View>
          ) : (
            <View style={[styles.slide, { width, height, paddingBottom: insets.bottom + 48 }]}>
              <MockIllustration asset={item ? 'garden' : 'interior'} crop={[0, 36, 365, 509]}
                style={{ position: 'absolute', top: 0, left: 0, right: 0, height: width * 509 / 365 }} />
              <LinearGradient colors={['#00000016', '#17171400', '#15191E']} locations={[0, 0.44, 1]}
                style={[StyleSheet.absoluteFill, { height: width * 509 / 365 }]} />
              <T v="title" color={colors.paper} style={styles.title}>{slide.title}</T>
              <T v="bodySm" color={colors.paper} style={{ marginTop: 9 }}>{slide.body}</T>
              <MockButton title="Далее" icon={ArrowUpRight} light onPress={() => carousel.current?.scrollToIndex({ index: item + 1 })}
                style={{ marginTop: 14 }} />
            </View>
          );
        }} />
      <Pressable accessibilityRole="button" onPress={() => selectCity()} style={[styles.skip, { top: insets.top + 7 }]}>
        <T v="caption" color={page === 2 ? mock.muted : colors.paper}>Пропустить</T>
      </Pressable>
      {page !== 2 ? <View style={[styles.dots, { bottom: insets.bottom + 12 }]}>
        {[0, 1, 2].map((index) => <View key={index} style={[styles.dot, index === page && { backgroundColor: mock.accent }]} />)}
      </View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  slide: { justifyContent: 'flex-end', paddingHorizontal: 22, backgroundColor: colors.carbon },
  title: { fontSize: 23, lineHeight: 27 },
  welcomeCopy: { paddingHorizontal: 24, paddingTop: 28 },
  login: { alignSelf: 'center', padding: 12 },
  skip: { position: 'absolute', right: 14, padding: 10 },
  dots: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', gap: 5, backgroundColor: '#FFFFFF44', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 9 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.paper },
});
