/** UI-kit «Кирпичи» (ТЗ 6.4). Только токены — без магических цветов. */
import { useRouter } from 'expo-router';
import { Check, ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import React, { ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  InputAccessoryView,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  RefreshControl,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput as NativeTextInput,
  TextInputProps,
  TextProps,
  TextStyle,
  TouchableWithoutFeedback,
  useWindowDimensions,
  Dimensions,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, gilroyFor, inputType, isGilroy, radius, type, TypeVariant } from '@/theme/tokens';
import RA, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring, FadeIn, ZoomIn } from 'react-native-reanimated';

import { Pressable } from './Pressable';

// Android: пропорции выравнивает плагин with-android-design-width (ширина экрана как у iPhone),
// поэтому шрифты одинаковые на обеих платформах; системное увеличение шрифта на Android не применяем.
const textScaleLimit = Platform.OS === 'android' ? 1 : 1.3;
// Android-экраны обычно уже iPhone (360–390 dp против ~402 pt): текст уменьшаем пропорционально ширине,
// чтобы строки помещались так же, как на iPhone. Вёрстка в dp остаётся честной (без подмены плотности).
const ANDROID_TEXT = Platform.OS === 'android' ? Math.min(1, Math.max(0.86, Dimensions.get('window').width / 402)) : 1;

export const TextInput = React.forwardRef<React.ComponentRef<typeof NativeTextInput>, TextInputProps>(function TextInput({ style, ...props }, ref) {
  return <NativeTextInput ref={ref} maxFontSizeMultiplier={Platform.OS === 'android' ? textScaleLimit : undefined}
    {...props} style={style} />;
});

// ---------- Typography ----------
export function T({ v = 'body', color, center, style, weight, ...rest }: TextProps & {
  v?: TypeVariant; color?: string; center?: boolean; weight?: 400 | 500 | 600 | 700;
}) {
  const wf = weight ? { fontWeight: String(weight) as TextStyle['fontWeight'] } : null;
  const flat = StyleSheet.flatten([type[v], wf, color ? { color } : null, center ? { textAlign: 'center' } : null, style]) as TextStyle;
  // Gilroy: вес выбираем файлом шрифта (Gilroy-Semibold и т.д.), а не fontWeight — иначе iOS подменит начертание.
  let final: TextStyle = isGilroy(flat.fontFamily) ? { ...flat, fontFamily: gilroyFor(flat.fontWeight), fontWeight: undefined } : flat;
  if (ANDROID_TEXT < 1 && final.fontSize) {
    final = { ...final, fontSize: final.fontSize * ANDROID_TEXT, lineHeight: final.lineHeight ? final.lineHeight * ANDROID_TEXT : undefined };
  }
  return <Text maxFontSizeMultiplier={textScaleLimit} {...rest} style={final} />;
}

export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };

// ---------- Buttons ----------
type BtnProps = {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'destructive' | 'dark';
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
  testID?: string;
};

export function Button({ title, onPress, variant = 'primary', loading, disabled, icon, style, small, testID }: BtnProps) {
  const isDisabled = disabled || loading;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.btn,
        small && { height: 44 },
        variant === 'primary' && { backgroundColor: pressed ? colors.emberPressed : colors.ember },
        variant === 'secondary' && { backgroundColor: pressed ? colors.warmTile : 'transparent', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
        variant === 'destructive' && { backgroundColor: pressed ? colors.dangerTint : 'transparent', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
        variant === 'dark' && { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.graphite },
        variant === 'ghost' && { backgroundColor: 'transparent', height: 44, paddingHorizontal: 0 },
        isDisabled && variant === 'primary' && { backgroundColor: colors.warmTile },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? colors.paper : colors.ink} />
      ) : (
        <View style={s.row}>
          {icon ? <View style={{ marginRight: 8 }}>{icon}</View> : null}
          <T
            v={variant === 'ghost' ? 'bodySm' : 'body'}
            weight={variant === 'primary' ? 600 : 500}
            color={
              isDisabled && variant === 'primary'
                ? colors.steel
                : variant === 'primary' || variant === 'dark'
                  ? colors.paper
                  : variant === 'destructive'
                    ? colors.danger
                    : colors.ink
            }
          >
            {title}
          </T>
        </View>
      )}
    </Pressable>
  );
}

export function IconButton({ children, onPress, label, style, glass }: {
  children: ReactNode; onPress?: () => void; label: string; style?: StyleProp<ViewStyle>; glass?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      scaleTo={0.86}
      style={[s.iconBtn, glass && s.glass, style]}
    >
      {children}
    </Pressable>
  );
}

// ---------- Keyboard ----------
/** Панель «Готово» над клавиатурой iOS: у цифровой клавиатуры нет своей кнопки закрытия. */
export function KeyboardDoneBar({ id }: { id: string }) {
  if (Platform.OS !== 'ios') return null;
  return (
    <InputAccessoryView nativeID={id}>
      <View style={s.kbBar}>
        <Pressable onPress={() => Keyboard.dismiss()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Скрыть клавиатуру">
          <T v="body" weight={600} color={colors.ember}>Готово</T>
        </Pressable>
      </View>
    </InputAccessoryView>
  );
}

export function useDoneBarId() {
  return 'kb-' + useId().replace(/[^a-zA-Z0-9]/g, '');
}

/** Тап по пустому месту закрывает клавиатуру. */
export function DismissKeyboard({ children }: { children: ReactNode }) {
  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
      <View style={{ flex: 1 }}>{children}</View>
    </TouchableWithoutFeedback>
  );
}

// ---------- Inputs ----------
type InputProps = TextInputProps & { label?: string; error?: string; prefix?: ReactNode; suffix?: ReactNode; hint?: string; fieldStyle?: StyleProp<ViewStyle> };

export function Input({ label, error, prefix, suffix, hint, style, fieldStyle, ...rest }: InputProps) {
  const [focus, setFocus] = React.useState(false);
  const doneId = useDoneBarId();
  const ref = React.useRef<React.ComponentRef<typeof NativeTextInput>>(null);
  return (
    <View style={{ marginBottom: 16 }}>
      {label ? <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8 }}>{label}</T> : null}
      {/* Касание в любом месте поля ставит курсор: раньше у многострочного поля работала только первая строка. */}
      <Pressable feedback="none" accessible={false} onPress={() => ref.current?.focus()} style={[s.input, rest.multiline && { height: undefined, minHeight: 104, alignItems: 'flex-start', paddingVertical: 14 },
        fieldStyle, focus && { borderColor: colors.ink }, !!error && { borderColor: colors.danger }]}>
        {prefix}
        <TextInput
          ref={ref}
          placeholderTextColor={colors.steel}
          onFocus={(e) => { setFocus(true); rest.onFocus?.(e); }}
          onBlur={(e) => { setFocus(false); rest.onBlur?.(e); }}
          style={[rest.multiline ? type.body : inputType.body, { flex: 1, padding: 0, alignSelf: rest.multiline ? 'auto' : 'center', textAlignVertical: rest.multiline ? 'top' : 'center' }, style]}
          inputAccessoryViewID={doneId}
          returnKeyType={rest.multiline ? 'default' : 'done'}
          submitBehavior={rest.multiline ? 'newline' : 'blurAndSubmit'}
          {...rest}
        />
        {suffix}
      </Pressable>
      <KeyboardDoneBar id={doneId} />
      {error ? <T v="caption" color={colors.danger} style={{ marginTop: 4 }}>{error}</T> : hint ? <T v="caption" style={{ marginTop: 4 }}>{hint}</T> : null}
    </View>
  );
}

// ---------- Chips, badges ----------
export function Chip({ label, selected, onPress, icon, style }: {
  label: string; selected?: boolean; onPress?: () => void; icon?: ReactNode; style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      haptic={onPress ? 'selection' : undefined}
      style={[s.chip, selected && { backgroundColor: colors.emberTint, borderColor: colors.emberTint }, style]}
    >
      {icon ? <View style={{ marginRight: 6 }}>{icon}</View> : null}
      <T v="bodySm" weight={500} color={selected ? colors.ember : colors.muted}>{label}</T>
    </Pressable>
  );
}

export function Tag({ label, tone = 'neutral', icon }: { label: string; tone?: 'neutral' | 'ember' | 'success' | 'warning' | 'danger' | 'dark'; icon?: ReactNode }) {
  const map = {
    neutral: [colors.warmTile, colors.muted],
    ember: [colors.emberTint, colors.ember],
    success: [colors.successTint, colors.success],
    warning: [colors.warningTint, colors.warning],
    danger: [colors.dangerTint, colors.danger],
    dark: [colors.carbon, colors.paper],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[s.tag, { backgroundColor: bg }]}>
      {icon ? <View style={{ marginRight: 4 }}>{icon}</View> : null}
      <T v="caption" weight={600} color={fg}>{label}</T>
    </View>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const { LISTING_STATUS } = require('@/lib/format');
  const st = LISTING_STATUS[status] || { label: status, tone: 'neutral' };
  return <Tag label={st.label} tone={st.tone} />;
}

// ---------- Layout ----------
export function Card({ children, style, onPress, filled }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; filled?: boolean }) {
  const st = [s.card, filled && { backgroundColor: colors.warmTile, shadowOpacity: 0, elevation: 0 }, style];
  if (onPress) return <Pressable onPress={onPress} style={st}>{children}</Pressable>;
  return <View style={st}>{children}</View>;
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: 1, backgroundColor: colors.fog }, style]} />;
}

export function Header({ title, onBack, right, transparent, subtitle }: {
  title?: string; onBack?: (() => void) | false; right?: ReactNode; transparent?: boolean; subtitle?: string;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.header, { paddingTop: insets.top, height: 56 + insets.top }, transparent && { backgroundColor: 'transparent' }]}>
      <View style={{ width: 88, flexDirection: 'row' }}>
        {onBack !== false ? (
          <IconButton label="Назад" onPress={onBack || (() => (router.canGoBack() ? router.back() : router.replace('/')))}>
            <View style={s.backCircle}><ChevronLeft color={colors.ink} size={20} strokeWidth={1.6} /></View>
          </IconButton>
        ) : null}
      </View>
      <View style={{ flex: 1, alignItems: 'center' }}>
        {title ? <T v="subheading" weight={600} numberOfLines={1}>{title}</T> : null}
        {subtitle ? <T v="caption" color={colors.muted} numberOfLines={1}>{subtitle}</T> : null}
      </View>
      <View style={{ width: 88, flexDirection: 'row', justifyContent: 'flex-end' }}>{right}</View>
    </View>
  );
}

export function Screen({ children, scroll = true, scrollEnabled = true, refreshing, onRefresh, footer, style, contentStyle, header }: {
  children: ReactNode; scroll?: boolean; scrollEnabled?: boolean; refreshing?: boolean; onRefresh?: () => void; footer?: ReactNode;
  style?: StyleProp<ViewStyle>; contentStyle?: StyleProp<ViewStyle>; header?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={[{ flex: 1, backgroundColor: colors.canvas }, style]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {header}
      {scroll ? (
        <ScrollView
          scrollEnabled={scrollEnabled}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          onScrollBeginDrag={Platform.OS === 'android' ? Keyboard.dismiss : undefined}
          contentContainerStyle={[{ padding: 16, paddingBottom: footer ? 24 : insets.bottom + 24 }, contentStyle]}
          refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.ember} /> : undefined}
        >
          <Pressable onPress={Keyboard.dismiss} accessible={false}>{children}</Pressable>
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, contentStyle]}>{children}</View>
      )}
      {footer ? <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

export function Section({ title, action, onAction, children, style }: {
  title: string; action?: string; onAction?: () => void; children?: ReactNode; style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ marginTop: 32 }, style]}>
      <View style={[s.row, { justifyContent: 'space-between', marginBottom: 16 }]}>
        <T v="title" style={{ flex: 1 }}>{title}</T>
        {action ? (
          <Pressable onPress={onAction} hitSlop={8}>
            <T v="bodySm" weight={600} color={colors.ember}>{action}</T>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

export function Row({ children, style, gap = 8 }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[s.row, { gap }, style]}>{children}</View>;
}

export function ListRow({ title, subtitle, left, right, onPress, danger, chevron = true }: {
  title: string; subtitle?: string; left?: ReactNode; right?: ReactNode; onPress?: () => void; danger?: boolean; chevron?: boolean;
}) {
  return (
    <Pressable onPress={onPress} feedback="highlight" style={s.listRow}>
      {left ? <View style={{ marginRight: 12 }}>{left}</View> : null}
      <View style={{ flex: 1 }}>
        <T v="body" color={danger ? colors.danger : colors.ink}>{title}</T>
        {subtitle ? <T v="bodySm" color={colors.muted}>{subtitle}</T> : null}
      </View>
      {right}
      {chevron && onPress ? <ChevronRight size={20} color={colors.steel} strokeWidth={1.5} /> : null}
    </Pressable>
  );
}

// ---------- Avatar ----------
export function Avatar({ name, size = 48, uri, initials }: { name?: string; size?: number; uri?: string | null; initials?: string }) {
  const { Image } = require('expo-image');
  const ini = initials || ((name || '').match(/[\p{L}\d]+/gu) || ['?']).slice(0, 2).map((p: string) => p[0]).join('').toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.emberTint, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {uri ? <Image source={{ uri }} style={{ width: size, height: size }} contentFit="cover" /> : (
        <T v={size > 56 ? 'title' : 'subheading'} weight={600} color={colors.ember} style={{ fontSize: size * 0.36, lineHeight: size * 0.5 }}>{ini}</T>
      )}
    </View>
  );
}

// ---------- Selection controls ----------
export function Checkbox({ checked, onChange, label, children }: { checked: boolean; onChange: (v: boolean) => void; label?: string; children?: ReactNode }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={() => onChange(!checked)} haptic="selection" scaleTo={0.97} style={[s.row, { alignItems: 'flex-start', paddingVertical: 8 }]} hitSlop={4}>
      <View style={[s.checkbox, checked && { backgroundColor: colors.ember, borderColor: colors.ember }]}>
        {checked ? <RA.View entering={ZoomIn.springify().damping(14).stiffness(320)}><Check size={16} color={colors.paper} strokeWidth={3} /></RA.View> : null}
      </View>
      <View style={{ flex: 1, marginLeft: 12 }}>{label ? <T v="bodySm" color={colors.ink}>{label}</T> : children}</View>
    </Pressable>
  );
}

export function Radio({ selected, onPress, label, subtitle }: { selected: boolean; onPress: () => void; label: string; subtitle?: string }) {
  return (
    <Pressable onPress={onPress} haptic="selection" accessibilityRole="radio" accessibilityState={{ selected }} style={[s.radioRow, selected && { borderColor: colors.ember }]}>
      <View style={{ flex: 1 }}>
        <T v="body" weight={500}>{label}</T>
        {subtitle ? <T v="bodySm">{subtitle}</T> : null}
      </View>
      <View style={[s.radio, selected && { borderColor: colors.ember }]}>{selected ? <RA.View entering={ZoomIn.springify().damping(14).stiffness(320)} style={s.radioDot} /> : null}</View>
    </Pressable>
  );
}

const TOGGLE_SPRING = { damping: 18, stiffness: 260, mass: 0.7 };

/** Переключатель как UISwitch: бегунок едет пружиной, цвет перетекает, при удержании бегунок вытягивается. */
export function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const on = useSharedValue(value ? 1 : 0);
  const held = useSharedValue(0);
  useEffect(() => { on.value = withSpring(value ? 1 : 0, TOGGLE_SPRING); }, [value, on]);
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(on.value, [0, 1], [colors.line, colors.ember]) }));
  const knob = useAnimatedStyle(() => {
    const stretch = held.value * 6;
    return { width: 24 + stretch, transform: [{ translateX: on.value * (20 - stretch) }] };
  });
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: value }} feedback="none" haptic="light"
      onPressIn={() => { held.value = withSpring(1, TOGGLE_SPRING); }} onPressOut={() => { held.value = withSpring(0, TOGGLE_SPRING); }}
      onPress={() => onChange(!value)} hitSlop={6}>
      <RA.View style={[s.toggle, track]}>
        <RA.View style={[s.knob, knob]} />
      </RA.View>
    </Pressable>
  );
}

/** Сегменты как UISegmentedControl: белая «таблетка» переезжает к выбранному сегменту пружиной. */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const [w, setW] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const pos = useSharedValue(index);
  useEffect(() => { pos.value = withSpring(index, { damping: 20, stiffness: 240, mass: 0.8 }); }, [index, pos]);
  const segW = options.length ? (w - 8) / options.length : 0;
  const thumb = useAnimatedStyle(() => ({ width: segW, transform: [{ translateX: pos.value * segW }] }));
  return (
    <View style={s.segmented} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w ? <RA.View pointerEvents="none" style={[s.segmentThumb, thumb]} /> : null}
      {options.map((o) => (
        <Pressable key={o.value} accessibilityRole="tab" accessibilityState={{ selected: value === o.value }} scaleTo={0.95}
          haptic={value === o.value ? undefined : 'selection'} onPress={() => onChange(o.value)} style={s.segment}>
          <T v="bodySm" weight={value === o.value ? 600 : 500} color={colors.ink}>{o.label}</T>
        </Pressable>
      ))}
    </View>
  );
}

export function Tabs<K extends string>({ value, items, onChange }: { value: K; items: { key: K; label: string; count?: number }[]; onChange: (k: K) => void }) {
  return (
    <View style={{ height: 52, backgroundColor: colors.canvas, zIndex: 2, justifyContent: 'center' }}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, alignItems: 'center' }}>
      {items.map((it) => {
        const on = value === it.key;
        return (
          <Pressable key={it.key} accessibilityRole="tab" accessibilityState={{ selected: on }} haptic={on ? undefined : 'selection'} onPress={() => onChange(it.key)} style={[s.pill, on && s.pillOn]}>
            <T v="bodySm" weight={500} color={on ? colors.ember : colors.muted}>
              {it.label}{it.count !== undefined ? ` ${it.count}` : ''}
            </T>
          </Pressable>
        );
      })}
    </ScrollView>
    </View>
  );
}

export function ProgressSteps({ step, total }: { step: number; total: number }) {
  return (
    <View style={{ height: 4, backgroundColor: colors.warmTile, borderRadius: 2, overflow: 'hidden' }}>
      <View style={{ width: `${(step / total) * 100}%`, height: 4, backgroundColor: colors.ember }} />
    </View>
  );
}

// ---------- States ----------
export function EmptyState({ icon, title, text, action, onAction, secondary }: {
  icon?: ReactNode; title: string; text?: string; action?: string; onAction?: () => void; secondary?: boolean;
}) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24 }}>
      {icon}
      <T v="heading" center style={{ marginTop: 16 }}>{title}</T>
      {text ? <T v="bodySm" center color={colors.muted} style={{ marginTop: 8 }}>{text}</T> : null}
      {action ? <Button title={action} onPress={onAction} variant={secondary ? 'secondary' : 'primary'} style={{ marginTop: 24, alignSelf: 'stretch' }} /> : null}
    </View>
  );
}

export function Skeleton({ w = '100%', h = 16, r = 6, style }: { w?: number | `${number}%`; h?: number; r?: number; style?: StyleProp<ViewStyle> }) {
  const a = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(a, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(a, { toValue: 0.5, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [a]);
  return <Animated.View style={[{ width: w, height: h, borderRadius: r, backgroundColor: colors.warmTile, opacity: a }, style]} />;
}

/**
 * Индикатор загрузки: по центру свободного места (весь экран, список или блок), крупный и заметный.
 * Появляется плавно и с короткой задержкой — быстрые загрузки не мигают спиннером.
 */
export function Loader({ label, inline }: { label?: string; inline?: boolean }) {
  return (
    <RA.View entering={FadeIn.delay(120).duration(220)} style={inline ? s.loaderInline : s.loader}
      accessible accessibilityRole="progressbar" accessibilityLabel={label || 'Загрузка'}>
      <View style={s.loaderBadge}><ActivityIndicator size="large" color={colors.ember} /></View>
      {label ? <T v="bodySm" color={colors.muted} style={{ marginTop: 12 }}>{label}</T> : null}
    </RA.View>
  );
}

export function ErrorState({ error, onRetry }: { error: any; onRetry?: () => void }) {
  return <EmptyState title={error?.code === 'network' ? 'Нет соединения' : 'Что-то пошло не так'} text={error?.message} action={onRetry ? 'Повторить' : undefined} onAction={onRetry} secondary />;
}

// ---------- Bottom sheet ----------
export function Sheet({ visible, onClose, onDismiss, children, title, dismissible = true }: {
  visible: boolean; onClose: () => void; onDismiss?: () => void; children: ReactNode; title?: string; dismissible?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [presented, setPresented] = useState(false);
  const [sheetHeight, setSheetHeight] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [progress] = useState(() => new Animated.Value(0));
  const [drag] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active) setReduceMotion(value);
    }).catch(() => {});
    return () => {
      active = false;
      listener.remove();
    };
  }, []);

  useEffect(() => {
    if (!presented) return;
    if (visible) drag.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: reduceMotion ? 0 : visible ? 240 : 190,
      easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.quad),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished && !visible) {
        drag.setValue(0);
        setPresented(false);
      }
    });
    return () => animation.stop();
  }, [drag, presented, progress, reduceMotion, visible]);

  const swipe = useMemo(() => {
    const reset = () => Animated.spring(drag, { toValue: 0, speed: 22, bounciness: 0, useNativeDriver: true }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) => dismissible && gesture.dy > 7 && gesture.dy > Math.abs(gesture.dx),
      onPanResponderGrant: () => drag.stopAnimation(),
      onPanResponderMove: (_, gesture) => drag.setValue(Math.max(0, gesture.dy)),
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dy > 65 || (gesture.dy > 20 && gesture.vy > 0.75)) {
          Keyboard.dismiss();
          onClose();
        }
        reset();
      },
      onPanResponderTerminate: reset,
    });
  }, [dismissible, drag, onClose]);

  const slide = progress.interpolate({ inputRange: [0, 1], outputRange: [(sheetHeight || height) + 16, 0] });

  return (
    <Modal visible={visible || presented} transparent animationType="none" onShow={() => setPresented(true)}
      onRequestClose={dismissible ? onClose : () => {}} onDismiss={onDismiss} statusBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: progress, backgroundColor: colors.overlay }]}>
        <Pressable feedback="none" disabled={!dismissible} style={StyleSheet.absoluteFill} onPress={() => (Keyboard.isVisible() ? Keyboard.dismiss() : onClose())}
          accessibilityRole="button" accessibilityLabel="Закрыть" />
      </Animated.View>
      <KeyboardAvoidingView pointerEvents="box-none" behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={s.sheetViewport}>
        <Animated.View onLayout={({ nativeEvent }) => setSheetHeight(nativeEvent.layout.height)}
          style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8, transform: [{ translateY: Animated.add(slide, drag) }] }]}>
          <View {...swipe.panHandlers}>
            <View style={s.sheetGrip}><View style={s.handle} /></View>
            {title ? (
              <View style={[s.row, { justifyContent: 'space-between', marginBottom: 16 }]}>
                <T v="heading" style={{ flex: 1 }}>{title}</T>
                {dismissible ? <IconButton label="Закрыть" onPress={onClose}><X color={colors.ink} size={22} strokeWidth={1.5} /></IconButton> : null}
              </View>
            ) : null}
          </View>
          <Pressable onPress={Keyboard.dismiss} accessible={false}>{children}</Pressable>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---------- Toast ----------
type ToastState = { text: string; action?: string; onAction?: () => void } | null;
let toastSetter: ((t: ToastState) => void) | null = null;
export function toast(text: string, action?: string, onAction?: () => void) {
  toastSetter?.({ text, action, onAction });
}

export function ToastHost() {
  const [t, setT] = React.useState<ToastState>(null);
  const insets = useSafeAreaInsets();
  useEffect(() => {
    toastSetter = setT;
    return () => { toastSetter = null; };
  }, []);
  useEffect(() => {
    if (!t) return;
    const id = setTimeout(() => setT(null), 3500);
    return () => clearTimeout(id);
  }, [t]);
  if (!t) return null;
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', paddingBottom: insets.bottom + 72, paddingHorizontal: 16 }]}>
      <View style={s.toast}>
        <T v="bodySm" weight={500} color={colors.paper} style={{ flex: 1 }}>{t.text}</T>
        {t.action ? (
          <Pressable onPress={() => { t.onAction?.(); setT(null); }}>
            <T v="bodySm" weight={600} color={colors.ember}>{t.action}</T>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function Banner({ text }: { text: string }) {
  return (
    <View style={{ backgroundColor: colors.carbon, paddingVertical: 6, paddingHorizontal: 16 }}>
      <T v="caption" color={colors.paper} center>{text}</T>
    </View>
  );
}

export function KV({ label, value }: { label: string; value?: string | number | null }) {
  return (
    <View style={[s.row, { justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }]}>
      <T v="bodySm" color={colors.muted} style={{ flex: 1 }}>{label}</T>
      <T v="bodySm" color={colors.ink} weight={500} style={{ flex: 1, textAlign: 'right' }}>{value ?? '—'}</T>
    </View>
  );
}

export const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  loader: { flex: 1, minHeight: 220, alignItems: 'center', justifyContent: 'center', padding: 24 },
  loaderInline: { minHeight: 96, alignItems: 'center', justifyContent: 'center', padding: 16 },
  loaderBadge: { width: 64, height: 64, borderRadius: 20, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center', shadowColor: '#5B4A36', shadowOpacity: 0.1, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  btn: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  glass: { backgroundColor: colors.glass, width: 48, height: 48, borderRadius: 24 },
  input: { height: 52, borderRadius: 14, backgroundColor: colors.paper, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 },
  chip: { height: 38, paddingHorizontal: 16, borderRadius: 20, backgroundColor: 'transparent', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, flexDirection: 'row', alignItems: 'center' },
  tag: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, height: 24, borderRadius: 12, alignSelf: 'flex-start' },
  card: { backgroundColor: colors.paper, borderRadius: 14, padding: 16, shadowColor: '#5B4A36', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  header: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.canvas, paddingHorizontal: 12 },
  backCircle: { width: 36, height: 36, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  pill: { minHeight: 36, paddingHorizontal: 16, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, justifyContent: 'center' },
  pillOn: { backgroundColor: colors.emberTint, borderColor: colors.emberTint },
  footer: { paddingHorizontal: 16, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, backgroundColor: colors.canvas },
  listRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, minHeight: 56, marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 12 },
  checkbox: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.2, borderColor: colors.line, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  radioRow: { flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 14, borderWidth: 1, borderColor: colors.paper, backgroundColor: colors.paper, marginBottom: 10, shadowColor: '#5B4A36', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.ember },
  toggle: { width: 48, height: 28, borderRadius: 14, backgroundColor: colors.line, padding: 2 },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.paper },
  segmented: { flexDirection: 'row', backgroundColor: colors.warmTile, borderRadius: 22, padding: 4 },
  segment: { flex: 1, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, borderWidth: 1, borderColor: 'transparent' },
  segmentThumb: { position: 'absolute', top: 4, left: 4, height: 36, borderRadius: 18, backgroundColor: colors.paper, shadowColor: '#5B4A36', shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  sheet: { backgroundColor: colors.paper, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, padding: 16, paddingTop: 8, maxHeight: '90%', shadowColor: colors.abyss, shadowOpacity: 0.15, shadowRadius: 24, shadowOffset: { width: 0, height: -4 }, elevation: 16 },
  sheetViewport: { flex: 1, justifyContent: 'flex-end' },
  sheetGrip: { minHeight: 22, alignItems: 'center', justifyContent: 'center', marginBottom: 5 },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.line },
  kbBar: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', height: 44, paddingHorizontal: 16, backgroundColor: colors.fog, borderTopWidth: 1, borderTopColor: colors.mist },
  toast: { backgroundColor: colors.carbon, borderRadius: radius.card, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 16 },
});
