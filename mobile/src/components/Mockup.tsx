import { Image, ImageSource } from 'expo-image';
import { LucideIcon } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { T } from '@/components/ui';
import { colors } from '@/theme/tokens';
import { Pressable } from './Pressable';

export const mock = {
  paper: '#F4F1EC',
  line: '#D4CEC6',
  track: '#ECE7E0',
  accent: colors.ember,
  tint: colors.emberTint,
  muted: '#8A847C',
  button: '#A69D92',
  light: '#F0F3F3',
} as const;

const assets: Record<string, { source: ImageSource | number; width: number; height: number }> = {
  interior: { source: require('../../assets/mockup-illustrations/interior.png'), width: 365, height: 790 },
  garden: { source: require('../../assets/mockup-illustrations/garden.png'), width: 365, height: 790 },
  elevation: { source: require('../../assets/mockup-illustrations/elevation.png'), width: 365, height: 790 },
  homes: { source: require('../../assets/mockup-illustrations/homes.png'), width: 365, height: 790 },
  realtors: { source: require('../../assets/mockup-illustrations/realtors.png'), width: 365, height: 790 },
};

export function MockIllustration({ asset, crop, style }: {
  asset: keyof typeof assets;
  crop: readonly [x: number, y: number, width: number, height: number];
  style?: StyleProp<ViewStyle>;
}) {
  const [x, y, width, height] = crop;
  const image = assets[asset];
  return (
    <View aria-hidden style={[styles.crop, style]} pointerEvents="none">
      <Image source={image.source} contentFit="fill" style={{
        position: 'absolute', left: `${-100 * x / width}%`, top: `${-100 * y / height}%`,
        width: `${100 * image.width / width}%`, height: `${100 * image.height / height}%`,
      }} />
    </View>
  );
}

export function MockButton({ title, onPress, selected, light, disabled, style, icon: Icon, leading }: {
  title: string; onPress: () => void; selected?: boolean; light?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; icon?: LucideIcon; leading?: boolean;
}) {
  const color = light ? colors.paper : selected ? mock.accent : mock.muted;
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.button, selected && styles.selected, light && styles.light,
        (pressed || disabled) && { opacity: 0.55 }, style]}>
      {Icon && leading ? <Icon size={13} color={color} /> : null}
      <T v="caption" weight={600} color={color}>{title}</T>
      {Icon && !leading ? <Icon size={13} color={color} /> : null}
    </Pressable>
  );
}

export function MockSlider({ label, min, max, step, value, onChange, format, onDragChange }: {
  label: string; min: number; max: number; step: number; value: number;
  onChange: (value: number) => void; format: (value: number) => string; onDragChange?: (dragging: boolean) => void;
}) {
  const [width, setWidth] = useState(0);
  const [dragging, setDragging] = useState(false);
  const thumbSize = 26;
  const travel = Math.max(0, width - thumbSize);
  const changeInteraction = (active: boolean) => {
    setDragging(active);
    onDragChange?.(active);
  };
  const origin = useRef({ pageX: 0, localX: 0 });
  const update = (location: number) => {
    if (travel <= 0) return;
    const clamped = Math.min(1, Math.max(0, (location - thumbSize / 2) / travel));
    onChange(Math.max(min, Math.min(max, min + Math.round((clamped * (max - min)) / step) * step)));
  };
  const fill = Math.max(0, Math.min(1, (value - min) / (max - min)));
  return (
    <View style={styles.sliderBlock}>
      <View style={styles.sliderHeading}>
        <T v="subheading" weight={600} style={{ flex: 1 }}>{label}</T>
        <T v="caption" weight={600} color={colors.ink} style={[styles.sliderValue, dragging && styles.sliderValueActive]}>{format(value)}</T>
      </View>
      <View accessible accessibilityRole="adjustable" accessibilityLabel={label}
        accessibilityValue={{ min, max, now: value, text: format(value) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => onChange(Math.max(min, Math.min(max, value + (nativeEvent.actionName === 'increment' ? step : -step))))}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        onTouchStart={() => changeInteraction(true)}
        onTouchEnd={() => changeInteraction(false)}
        onTouchCancel={() => changeInteraction(false)}
        onStartShouldSetResponder={() => true}
        onResponderRelease={() => changeInteraction(false)}
        onResponderTerminate={() => changeInteraction(false)}
        onResponderTerminationRequest={() => false}
        onResponderGrant={({ nativeEvent }) => {
          origin.current = { pageX: nativeEvent.pageX, localX: nativeEvent.locationX };
          update(nativeEvent.locationX);
        }}
        onResponderMove={({ nativeEvent }) => update(origin.current.localX + nativeEvent.pageX - origin.current.pageX)}
        style={styles.trackTouch}>
        <View pointerEvents="none" style={styles.track}>
          <View style={[styles.fill, { width: travel * fill }]} />
        </View>
        <View pointerEvents="none" style={[styles.thumb, dragging && styles.thumbActive, { left: travel * fill }]}>
          <View style={styles.thumbDot} />
        </View>
      </View>
      <View style={styles.sliderLabels}>
        <T v="caption" color={mock.muted}>{format(min)}</T>
        <T v="caption" color={mock.muted}>{format(max)}</T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  crop: { overflow: 'hidden' },
  button: { flexDirection: 'row', gap: 5, minHeight: 34, paddingHorizontal: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: mock.line, borderRadius: 20, alignSelf: 'flex-start', alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: mock.tint, borderColor: mock.tint },
  light: { borderColor: '#FFFFFFA0' },
  sliderBlock: { marginTop: 17 },
  sliderHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sliderValue: { borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: mock.track, fontVariant: ['tabular-nums'] },
  sliderValueActive: { backgroundColor: mock.tint },
  trackTouch: { height: 44, justifyContent: 'center' },
  track: { height: 7, marginHorizontal: 13, borderRadius: 4, overflow: 'hidden', backgroundColor: mock.track },
  fill: { height: '100%', borderRadius: 4, backgroundColor: mock.accent },
  thumb: { position: 'absolute', height: 26, width: 26, borderRadius: 13, borderWidth: 1, borderColor: mock.line, backgroundColor: colors.paper,
    alignItems: 'center', justifyContent: 'center', shadowColor: colors.abyss, shadowOpacity: 0.14, shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  thumbActive: { borderColor: mock.accent, backgroundColor: mock.tint },
  thumbDot: { height: 11, width: 11, borderRadius: 6, backgroundColor: mock.accent },
  sliderLabels: { flexDirection: 'row', justifyContent: 'space-between' },
});
