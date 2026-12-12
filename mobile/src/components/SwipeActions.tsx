/**
 * Карточка, которую можно потянуть вправо: слева появляются круглые кнопки-иконки
 * «Редактировать» и «Удалить» (как в «Почте» и «Напоминаниях» iOS).
 * Открыта может быть только одна карточка: при открытии новой предыдущая закрывается.
 */
import { Pencil, Trash2 } from 'lucide-react-native';
import React, { ReactNode, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { Extrapolation, interpolate, SharedValue, useAnimatedStyle } from 'react-native-reanimated';

import { colors } from '@/theme/tokens';

import { haptic, Pressable } from './Pressable';

let openRow: SwipeableMethods | null = null;

const BTN = 48;
const GAP = 10;
const WIDTH = BTN * 2 + GAP * 3;

function ActionButton({ index, progress, label, bg, onPress, children }: {
  index: number; progress: SharedValue<number>; label: string; bg: string; onPress: () => void; children: ReactNode;
}) {
  // Кнопки «выпрыгивают» по очереди, пока карточка отъезжает.
  const style = useAnimatedStyle(() => {
    const p = interpolate(progress.value, [0.15 + index * 0.2, 0.75 + index * 0.2], [0, 1], Extrapolation.CLAMP);
    return { opacity: p, transform: [{ scale: 0.5 + p * 0.5 }] };
  });
  return (
    <Animated.View style={style}>
      <Pressable onPress={onPress} scaleTo={0.85} accessibilityRole="button" accessibilityLabel={label} hitSlop={4}
        style={[st.btn, { backgroundColor: bg }]}>
        {children}
      </Pressable>
    </Animated.View>
  );
}

export function SwipeActions({ children, onEdit, onDelete }: { children: ReactNode; onEdit?: () => void; onDelete?: () => void }) {
  const ref = useRef<SwipeableMethods>(null);
  if (!onEdit && !onDelete) return <>{children}</>;
  const run = (fn?: () => void) => () => { ref.current?.close(); fn?.(); };
  return (
    <Swipeable
      ref={ref}
      friction={1.6}
      leftThreshold={WIDTH / 2.5}
      overshootLeft={false}
      dragOffsetFromLeft={14}
      containerStyle={{ overflow: 'visible' }}
      onSwipeableWillOpen={() => {
        if (openRow && openRow !== ref.current) openRow.close();
        openRow = ref.current;
        haptic.light();
      }}
      onSwipeableClose={() => { if (openRow === ref.current) openRow = null; }}
      renderLeftActions={(progress) => (
        <View style={st.actions}>
          {onEdit ? (
            <ActionButton index={0} progress={progress} label="Редактировать" bg={colors.paper} onPress={run(onEdit)}>
              <Pencil color={colors.ink} size={20} strokeWidth={2} />
            </ActionButton>
          ) : null}
          {onDelete ? (
            <ActionButton index={onEdit ? 1 : 0} progress={progress} label="Удалить" bg={colors.danger} onPress={run(onDelete)}>
              <Trash2 color={colors.paper} size={20} strokeWidth={2} />
            </ActionButton>
          ) : null}
        </View>
      )}
    >
      {children}
    </Swipeable>
  );
}

const st = StyleSheet.create({
  actions: { width: WIDTH, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: GAP },
  btn: {
    width: BTN, height: BTN, borderRadius: BTN / 2, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#5B4A36', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3,
  },
});
