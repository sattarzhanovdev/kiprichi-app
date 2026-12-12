/**
 * Нажимаемый элемент в духе iOS: при касании мягко «утапливается» пружиной и чуть тускнеет,
 * при отпускании возвращается с лёгким отскоком. Если есть onLongPress — во время удержания
 * элемент продолжает сжиматься, а в момент срабатывания отдаёт тактильный отклик и «всплывает».
 *
 * Совместим с Pressable из react-native: style может быть функцией ({ pressed }) => style.
 * feedback: 'scale' (по умолчанию) | 'highlight' (строки списков — подсветка фона, как в UITableView) | 'none'.
 */
import * as Haptics from 'expo-haptics';
import React, { forwardRef, useCallback, useState } from 'react';
import {
  GestureResponderEvent,
  LayoutChangeEvent,
  Platform,
  Pressable as RNPressable,
  PressableProps as RNPressableProps,
  PressableStateCallbackType,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { colors } from '@/theme/tokens';

const AnimatedPressable = Animated.createAnimatedComponent(RNPressable);

// Быстро вниз без отскока, обратно — с небольшим «живым» перелётом, как у системных кнопок.
const DOWN = { duration: 110, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.Never };
const UP = { damping: 15, stiffness: 320, mass: 0.6, reduceMotion: ReduceMotion.Never };
const LONG_PRESS_MS = 420;

export type Feedback = 'scale' | 'highlight' | 'none';

export type PressableProps = Omit<RNPressableProps, 'style'> & {
  style?: StyleProp<ViewStyle> | ((state: PressableStateCallbackType) => StyleProp<ViewStyle>);
  feedback?: Feedback;
  /** Насколько сжимать (0.9…0.99). По умолчанию зависит от ширины: мелкое сжимается заметнее, крупное — едва. */
  scaleTo?: number;
  /** Тактильный отклик при нажатии (для переключателей, выбора). Долгое нажатие даёт отклик всегда. */
  haptic?: 'selection' | 'light' | 'medium';
};

export const haptic = {
  selection: () => { if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => {}); },
  light: () => { if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); },
  medium: () => { if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); },
  success: () => { if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); },
  error: () => { if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {}); },
};

const autoScale = (w: number) => (w <= 0 ? 0.96 : Math.min(0.985, Math.max(0.9, 1 - 10 / w)));

export const Pressable = forwardRef<View, PressableProps>(function Pressable(
  { style, feedback, scaleTo, haptic: tap, onPressIn, onPressOut, onPress, onLongPress, onLayout, delayLongPress, disabled, accessible, ...rest },
  ref,
) {
  const reduceMotion = useReducedMotion();
  const mode: Feedback = feedback ?? (accessible === false || (!onPress && !onLongPress) ? 'none' : 'scale');
  const [pressed, setPressed] = useState(false);
  const [width, setWidth] = useState(0);
  const scale = useSharedValue(1);
  const dim = useSharedValue(0);
  const target = scaleTo ?? autoScale(width);
  const longDelay = delayLongPress ?? LONG_PRESS_MS;

  const resolved = typeof style === 'function' ? style({ pressed, hovered: false } as PressableStateCallbackType) : style;
  // Подсветка начинается от собственного фона элемента, чтобы белые строки не становились прозрачными.
  const base = (mode === 'highlight' && (StyleSheet.flatten(resolved)?.backgroundColor as string)) || 'transparent';

  const animated = useAnimatedStyle(() => {
    if (mode === 'none') return {};
    if (mode === 'highlight') return { backgroundColor: interpolateColor(dim.value, [0, 1], [base, colors.warmTile]) };
    return { opacity: 1 - dim.value * 0.12, transform: [{ scale: scale.value }] };
  });

  const handleIn = useCallback((e: GestureResponderEvent) => {
    setPressed(true);
    if (mode !== 'none') {
      dim.value = withTiming(1, DOWN);
      if (mode === 'scale' && !reduceMotion) {
        // При удержании продолжаем плавно «вдавливать» — пользователь видит, что ждёт долгое нажатие.
        scale.value = onLongPress
          ? withSequence(withTiming(target, DOWN), withTiming(target - 0.04, { duration: longDelay - 110, easing: Easing.inOut(Easing.quad) }))
          : withTiming(target, DOWN);
      }
    }
    onPressIn?.(e);
  }, [mode, reduceMotion, onLongPress, target, longDelay, onPressIn, dim, scale]);

  const handleOut = useCallback((e: GestureResponderEvent) => {
    setPressed(false);
    if (mode !== 'none') {
      dim.value = withTiming(0, { duration: mode === 'highlight' ? 260 : 180 });
      if (mode === 'scale') scale.value = withSpring(1, UP);
    }
    onPressOut?.(e);
  }, [mode, onPressOut, dim, scale]);

  const handlePress = useCallback((e: GestureResponderEvent) => {
    if (tap) haptic[tap]();
    onPress?.(e);
  }, [tap, onPress]);

  const handleLong = useCallback((e: GestureResponderEvent) => {
    haptic.medium();
    if (mode === 'scale' && !reduceMotion) scale.value = withSequence(withSpring(1.03, UP), withSpring(1, UP));
    onLongPress?.(e);
  }, [mode, reduceMotion, onLongPress, scale]);

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    setWidth(e.nativeEvent.layout.width);
    onLayout?.(e);
  }, [onLayout]);

  return (
    <AnimatedPressable
      ref={ref as never}
      {...rest}
      accessible={accessible}
      disabled={disabled}
      // Как в UIScrollView: короткая задержка, чтобы при прокрутке карточки не «дёргались».
      unstable_pressDelay={rest.unstable_pressDelay ?? 40}
      delayLongPress={longDelay}
      onPressIn={handleIn}
      onPressOut={handleOut}
      onPress={onPress || tap ? handlePress : undefined}
      onLongPress={onLongPress ? handleLong : undefined}
      onLayout={mode === 'scale' && scaleTo === undefined ? handleLayout : onLayout}
      style={[resolved, animated]}
    />
  );
});
