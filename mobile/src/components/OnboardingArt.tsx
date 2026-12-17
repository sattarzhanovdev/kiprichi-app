import { Image } from 'expo-image';
import { Building2, Heart, Home, KeyRound, LucideIcon, MapPin, MessageCircle, Play, Search, Star, Trees, Warehouse } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation, Easing, SharedValue, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming,
} from 'react-native-reanimated';

import { mock } from '@/components/Mockup';
import { T } from '@/components/ui';
import { colors } from '@/theme/tokens';

const HOMES = [
  require('../../assets/onboarding/h1.webp'), require('../../assets/onboarding/h2.webp'), require('../../assets/onboarding/h3.webp'),
  require('../../assets/onboarding/h4.webp'), require('../../assets/onboarding/h5.webp'), require('../../assets/onboarding/h6.webp'),
  require('../../assets/onboarding/h7.webp'), require('../../assets/onboarding/h8.webp'), require('../../assets/onboarding/h9.webp'),
  require('../../assets/onboarding/h10.webp'), require('../../assets/onboarding/h11.webp'), require('../../assets/onboarding/h12.webp'),
  require('../../assets/onboarding/h13.webp'), require('../../assets/onboarding/h14.webp'),
];
type Art = { height: number; active: boolean };

/** Бесконечная лента: два одинаковых набора подряд, сдвиг ровно на ширину одного. */
function Marquee({ children, right, active, seconds }: { children: React.ReactNode; right?: boolean; active: boolean; seconds: number }) {
  const reduce = useReducedMotion();
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  useEffect(() => {
    if (!width || !active || reduce) return;
    x.value = 0;
    x.value = withRepeat(withTiming(1, { duration: seconds * 1000, easing: Easing.linear }), -1);
    return () => cancelAnimation(x);
  }, [active, reduce, seconds, width, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: right ? (x.value - 1) * width : -x.value * width }] }));
  return (
    <Animated.View style={[st.marquee, style]}>
      <View style={st.set} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>{children}</View>
      <View style={st.set}>{children}</View>
    </Animated.View>
  );
}

/** Экран «Добро пожаловать!»: ряды домиков едут навстречу друг другу, как показано стрелками в макете. */
export function HomesArt({ height, active }: Art) {
  const size = Math.min(84, (height - 3 * 14) / 4);
  const rows = [HOMES.slice(0, 7), HOMES.slice(7), [...HOMES.slice(3, 7), ...HOMES.slice(10, 13)], [...HOMES.slice(7, 10), ...HOMES.slice(0, 4)]];
  return (
    <View style={[st.center, { height, gap: 14 }]} aria-hidden pointerEvents="none">
      {rows.map((row, i) => (
        <View key={i} style={{ height: size, alignSelf: 'stretch' }}>
          <Marquee right={i % 2 === 0} active={active} seconds={26 + i * 3}>
            {row.map((source, j) => <View key={j} style={[st.tile, { width: size, height: size }]}>
              <Image source={source} style={{ width: size - 10, height: size - 10 }} contentFit="contain" /></View>)}
          </Marquee>
        </View>
      ))}
    </View>
  );
}

const TAGS: [LucideIcon, string][][] = [
  [[Building2, 'Квартиры'], [Home, 'Дома'], [Trees, 'Участки'], [Warehouse, 'Склады']],
  [[KeyRound, 'Аренда'], [Building2, 'Новостройки'], [Star, 'Проверено'], [MapPin, 'Рядом']],
  [[MapPin, 'Бишкек'], [MapPin, 'Ош'], [MapPin, 'Каракол'], [MapPin, 'Чолпон-Ата']],
  [[MessageCircle, 'Чат с автором'], [Play, 'Видеообзоры'], [Heart, 'Избранное'], [Search, 'Поиск']],
];

/** Плашки категорий: ряды движутся в разные стороны. */
export function TagsArt({ height, active }: Art) {
  return (
    <View style={[st.center, { height, gap: 16 }]} aria-hidden pointerEvents="none">
      {TAGS.map((row, i) => (
        <View key={i} style={{ height: 48, alignSelf: 'stretch' }}>
          <Marquee right={i % 2 === 1} active={active} seconds={20 + i * 3}>
            {row.map(([Icon, label]) => <View key={label} style={st.tag}><Icon size={18} color={colors.ember} strokeWidth={2} />
              <T v="body" weight={600}>{label}</T></View>)}
          </Marquee>
        </View>
      ))}
    </View>
  );
}

const DOTS = { cols: 6, rows: 6 };
const SPOTS: [number, number][] = [[1, 0], [4, 1], [2, 2], [0, 3], [5, 4], [3, 5], [4, 3], [1, 4]];

function Pop({ order, active, style, children }: { order: number; active: boolean; style: object; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (!active) return;
    v.value = reduce ? 1 : 0;
    if (!reduce) v.value = withDelay(120 + order * 110, withSpring(1, { damping: 11, stiffness: 170 }));
  }, [active, order, reduce, v]);
  const animated = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value * 2), transform: [{ scale: v.value }] }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** Сетка точек, на которой по очереди появляются дома. */
export function GridArt({ height, active }: Art) {
  const { width } = useWindowDimensions();
  const cell = Math.min((width - 40) / DOTS.cols, height / DOTS.rows);
  const size = cell * 1.3;
  return (
    <View style={[st.center, { height }]} aria-hidden pointerEvents="none">
      <View style={{ width: cell * DOTS.cols, height: cell * DOTS.rows }}>
        {Array.from({ length: DOTS.cols * DOTS.rows }, (_, i) => (
          <View key={i} style={[st.dot, { left: (i % DOTS.cols + 0.5) * cell - 2.5, top: (Math.floor(i / DOTS.cols) + 0.5) * cell - 2.5 }]} />
        ))}
        {SPOTS.map(([x, y], i) => (
          <Pop key={i} order={i} active={active} style={{ position: 'absolute', left: (x + 0.5) * cell - size / 2, top: (y + 0.5) * cell - size / 2 }}>
            <Image source={HOMES[(i * 3) % HOMES.length]} style={[st.house, { width: size, height: size, borderRadius: size / 4 }]} contentFit="contain" />
          </Pop>
        ))}
      </View>
    </View>
  );
}

const PILE: { icon: LucideIcon; x: number; y: number; turn: number; dark?: boolean }[] = [
  { icon: Heart, x: 0.17, y: 0.6, turn: -14 }, { icon: MapPin, x: 0.36, y: 0.5, turn: 8, dark: true }, { icon: Star, x: 0.57, y: 0.58, turn: -6 },
  { icon: MessageCircle, x: 0.24, y: 0.82, turn: 10, dark: true }, { icon: Play, x: 0.47, y: 0.8, turn: -8 }, { icon: KeyRound, x: 0.71, y: 0.8, turn: 13, dark: true },
  { icon: Home, x: 0.8, y: 0.57, turn: 7 },
];

function Falling({ order, active, drop, sway, turn, style, children }: {
  order: number; active: boolean; drop: number; sway: SharedValue<number>; turn: number; style: object; children: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (!active) return;
    v.value = reduce ? 1 : 0;
    if (!reduce) v.value = withDelay(order * 90, withSpring(1, { damping: 10, stiffness: 95 }));
  }, [active, order, reduce, v]);
  const animated = useAnimatedStyle(() => ({
    opacity: Math.min(1, v.value * 3),
    transform: [{ translateY: (v.value - 1) * drop }, { rotate: `${turn * v.value + sway.value * (order % 2 ? 3 : -3)}deg` }],
  }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** Карточка, в которую падают иконки возможностей приложения. */
export function PileArt({ height, active }: Art) {
  const { width } = useWindowDimensions();
  const reduce = useReducedMotion();
  const sway = useSharedValue(0);
  const box = { width: width - 48, height: height - 8 };
  const size = 68;
  useEffect(() => {
    if (!active || reduce) return;
    const move = { duration: 1700, easing: Easing.inOut(Easing.sin) };
    sway.value = withRepeat(withSequence(withTiming(1, move), withTiming(-1, move)), -1, true);
    return () => cancelAnimation(sway);
  }, [active, reduce, sway]);
  return (
    <View style={[st.center, { height }]} aria-hidden pointerEvents="none">
      <View style={[st.box, box]}>
        {PILE.map(({ icon: Icon, x, y, turn, dark }, i) => (
          <Falling key={i} order={i} active={active} drop={box.height} sway={sway} turn={turn}
            style={[st.app, { width: size, height: size, left: x * box.width - size / 2, top: y * box.height - size / 2 }, dark && { backgroundColor: colors.carbon }]}>
            <Icon size={32} color={dark ? colors.paper : colors.ember} strokeWidth={2} />
          </Falling>
        ))}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  marquee: { position: 'absolute', left: 0, top: 0, bottom: 0, flexDirection: 'row' },
  set: { flexDirection: 'row', gap: 14, paddingRight: 14 },
  tile: { borderRadius: 18, borderWidth: 1, borderColor: mock.track, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  tag: { height: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, borderRadius: 24, backgroundColor: mock.paper },
  dot: { position: 'absolute', width: 5, height: 5, borderRadius: 3, backgroundColor: mock.line },
  house: { backgroundColor: colors.paper },
  box: { borderRadius: 28, backgroundColor: mock.paper, overflow: 'hidden' },
  app: { position: 'absolute', borderRadius: 20, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
});
