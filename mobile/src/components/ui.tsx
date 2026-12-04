/** UI-kit «Кирпичи» (ТЗ 6.4). Только токены — без магических цветов. */
import { useRouter } from 'expo-router';
import { Check, ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import React, { ReactNode, useEffect, useId, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  InputAccessoryView,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextProps,
  TextStyle,
  TouchableWithoutFeedback,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, font, inputType, radius, type, TypeVariant } from '@/theme/tokens';

// ---------- Typography ----------
export function T({ v = 'body', color, center, style, weight, ...rest }: TextProps & {
  v?: TypeVariant; color?: string; center?: boolean; weight?: 400 | 500 | 600;
}) {
  const wf = weight ? { fontFamily: weight === 600 ? font.semibold : weight === 500 ? font.medium : font.regular } : null;
  return (
    <Text
      maxFontSizeMultiplier={1.3}
      {...rest}
      style={[type[v], wf, color ? { color } : null, center ? { textAlign: 'center' } : null, style]}
    />
  );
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
        variant === 'secondary' && { backgroundColor: pressed ? colors.fog : colors.paper, borderWidth: 1, borderColor: colors.mist },
        variant === 'destructive' && { backgroundColor: pressed ? colors.dangerTint : colors.paper, borderWidth: 1, borderColor: colors.mist },
        variant === 'dark' && { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.graphite },
        variant === 'ghost' && { backgroundColor: 'transparent', height: 44, paddingHorizontal: 0 },
        isDisabled && variant === 'primary' && { backgroundColor: colors.fog },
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
      style={({ pressed }) => [s.iconBtn, glass && s.glass, pressed && { opacity: 0.6 }, style]}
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
type InputProps = TextInputProps & { label?: string; error?: string; prefix?: ReactNode; suffix?: ReactNode; hint?: string };

export function Input({ label, error, prefix, suffix, hint, style, ...rest }: InputProps) {
  const [focus, setFocus] = React.useState(false);
  const doneId = useDoneBarId();
  return (
    <View style={{ marginBottom: 16 }}>
      {label ? <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8 }}>{label}</T> : null}
      <View style={[s.input, focus && { borderColor: colors.ink }, !!error && { borderColor: colors.danger }, rest.multiline && { height: undefined, minHeight: 104, alignItems: 'flex-start', paddingVertical: 14 }]}>
        {prefix}
        <TextInput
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
      </View>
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
      style={[s.chip, selected && { backgroundColor: colors.emberTint }, style]}
    >
      {icon ? <View style={{ marginRight: 6 }}>{icon}</View> : null}
      <T v="bodySm" weight={500} color={selected ? colors.ember : colors.ink}>{label}</T>
    </Pressable>
  );
}

export function Tag({ label, tone = 'neutral', icon }: { label: string; tone?: 'neutral' | 'ember' | 'success' | 'warning' | 'danger' | 'dark'; icon?: ReactNode }) {
  const map = {
    neutral: [colors.fog, colors.graphite],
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
  const st = [s.card, filled && { backgroundColor: colors.fog, borderWidth: 0 }, style];
  if (onPress) return <Pressable onPress={onPress} style={({ pressed }) => [...st, pressed && { opacity: 0.85 }]}>{children}</Pressable>;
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
            <ChevronLeft color={colors.ink} size={24} strokeWidth={1.5} />
          </IconButton>
        ) : null}
      </View>
      <View style={{ flex: 1, alignItems: 'center' }}>
        {title ? <T v="subheading" weight={600} numberOfLines={1}>{title}</T> : null}
        {subtitle ? <T v="caption" numberOfLines={1}>{subtitle}</T> : null}
      </View>
      <View style={{ width: 88, flexDirection: 'row', justifyContent: 'flex-end' }}>{right}</View>
    </View>
  );
}

export function Screen({ children, scroll = true, refreshing, onRefresh, footer, style, contentStyle, header }: {
  children: ReactNode; scroll?: boolean; refreshing?: boolean; onRefresh?: () => void; footer?: ReactNode;
  style?: StyleProp<ViewStyle>; contentStyle?: StyleProp<ViewStyle>; header?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={[{ flex: 1, backgroundColor: colors.paper }, style]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {header}
      {scroll ? (
        <ScrollView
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
            <T v="body" weight={500} color={colors.graphite}>{action}</T>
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
    <Pressable onPress={onPress} style={({ pressed }) => [s.listRow, pressed && { backgroundColor: colors.fog }]}>
      {left ? <View style={{ marginRight: 12 }}>{left}</View> : null}
      <View style={{ flex: 1 }}>
        <T v="body" color={danger ? colors.danger : colors.ink}>{title}</T>
        {subtitle ? <T v="bodySm">{subtitle}</T> : null}
      </View>
      {right}
      {chevron && onPress ? <ChevronRight size={20} color={colors.steel} strokeWidth={1.5} /> : null}
    </Pressable>
  );
}

// ---------- Avatar ----------
export function Avatar({ name, size = 48, uri, initials }: { name?: string; size?: number; uri?: string | null; initials?: string }) {
  const { Image } = require('expo-image');
  const ini = initials || (name || '?').split(/\s+/).slice(0, 2).map((p: string) => p[0]).join('').toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.fog, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {uri ? <Image source={{ uri }} style={{ width: size, height: size }} contentFit="cover" /> : (
        <T v={size > 56 ? 'title' : 'subheading'} weight={600} color={colors.graphite} style={{ fontSize: size * 0.36, lineHeight: size * 0.5 }}>{ini}</T>
      )}
    </View>
  );
}

// ---------- Selection controls ----------
export function Checkbox({ checked, onChange, label, children }: { checked: boolean; onChange: (v: boolean) => void; label?: string; children?: ReactNode }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={() => onChange(!checked)} style={[s.row, { alignItems: 'flex-start', paddingVertical: 8 }]} hitSlop={4}>
      <View style={[s.checkbox, checked && { backgroundColor: colors.ember, borderColor: colors.ember }]}>
        {checked ? <Check size={16} color={colors.paper} strokeWidth={3} /> : null}
      </View>
      <View style={{ flex: 1, marginLeft: 12 }}>{label ? <T v="bodySm" color={colors.ink}>{label}</T> : children}</View>
    </Pressable>
  );
}

export function Radio({ selected, onPress, label, subtitle }: { selected: boolean; onPress: () => void; label: string; subtitle?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected }} style={[s.radioRow, selected && { borderColor: colors.ember }]}>
      <View style={{ flex: 1 }}>
        <T v="body" weight={500}>{label}</T>
        {subtitle ? <T v="bodySm">{subtitle}</T> : null}
      </View>
      <View style={[s.radio, selected && { borderColor: colors.ember }]}>{selected ? <View style={s.radioDot} /> : null}</View>
    </Pressable>
  );
}

export function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: value }} onPress={() => onChange(!value)} style={[s.toggle, value && { backgroundColor: colors.ember }]}>
      <View style={[s.knob, value && { transform: [{ translateX: 20 }] }]} />
    </Pressable>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <View style={s.segmented}>
      {options.map((o) => (
        <Pressable key={o.value} onPress={() => onChange(o.value)} style={[s.segment, value === o.value && s.segmentActive]}>
          <T v="bodySm" weight={500} color={colors.ink}>{o.label}</T>
        </Pressable>
      ))}
    </View>
  );
}

export function Tabs<K extends string>({ value, items, onChange }: { value: K; items: { key: K; label: string; count?: number }[]; onChange: (k: K) => void }) {
  return (
    <View style={{ height: 46, borderBottomWidth: 1, borderBottomColor: colors.fog, backgroundColor: colors.paper, zIndex: 2 }}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 20 }}>
      {items.map((it) => (
        <Pressable key={it.key} onPress={() => onChange(it.key)} style={{ paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: value === it.key ? colors.ember : 'transparent' }}>
          <T v="bodySm" weight={500} color={value === it.key ? colors.ink : colors.pewter}>
            {it.label}{it.count !== undefined ? ` ${it.count}` : ''}
          </T>
        </Pressable>
      ))}
    </ScrollView>
    </View>
  );
}

export function ProgressSteps({ step, total }: { step: number; total: number }) {
  return (
    <View style={{ height: 4, backgroundColor: colors.fog, borderRadius: 2, overflow: 'hidden' }}>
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
      {text ? <T v="bodySm" center style={{ marginTop: 8 }}>{text}</T> : null}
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
  return <Animated.View style={[{ width: w, height: h, borderRadius: r, backgroundColor: colors.fog, opacity: a }, style]} />;
}

export function Loader() {
  return <View style={{ padding: 48, alignItems: 'center' }}><ActivityIndicator color={colors.ember} /></View>;
}

export function ErrorState({ error, onRetry }: { error: any; onRetry?: () => void }) {
  return <EmptyState title={error?.code === 'network' ? 'Нет соединения' : 'Что-то пошло не так'} text={error?.message} action={onRetry ? 'Повторить' : undefined} onAction={onRetry} secondary />;
}

// ---------- Bottom sheet ----------
export function Sheet({ visible, onClose, children, title }: { visible: boolean; onClose: () => void; children: ReactNode; title?: string }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable style={{ flex: 1, backgroundColor: colors.overlay }} onPress={() => (Keyboard.isVisible() ? Keyboard.dismiss() : onClose())} accessibilityLabel="Закрыть" />
        <Pressable onPress={Keyboard.dismiss} accessible={false} style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <View style={s.handle} />
          {title ? (
            <View style={[s.row, { justifyContent: 'space-between', marginBottom: 16 }]}>
              <T v="heading" style={{ flex: 1 }}>{title}</T>
              <IconButton label="Закрыть" onPress={onClose}><X color={colors.ink} size={22} strokeWidth={1.5} /></IconButton>
            </View>
          ) : null}
          {children}
        </Pressable>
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
    <View style={[s.row, { justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.fog }]}>
      <T v="bodySm" style={{ flex: 1 }}>{label}</T>
      <T v="bodySm" color={colors.ink} weight={500} style={{ flex: 1, textAlign: 'right' }}>{value ?? '—'}</T>
    </View>
  );
}

export const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  btn: { height: 52, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  glass: { backgroundColor: colors.glass, width: 48, height: 48, borderRadius: 24 },
  input: { height: 52, borderRadius: radius.input, backgroundColor: colors.fog, borderWidth: 1, borderColor: 'transparent', paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 },
  chip: { height: 40, paddingHorizontal: 16, borderRadius: radius.tag + 4, backgroundColor: colors.fog, flexDirection: 'row', alignItems: 'center' },
  tag: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, height: 26, borderRadius: radius.tag, alignSelf: 'flex-start' },
  card: { backgroundColor: colors.paper, borderRadius: radius.card, borderWidth: 1, borderColor: colors.mist, padding: 16 },
  header: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.paper, paddingHorizontal: 8 },
  footer: { paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.fog, backgroundColor: colors.paper },
  listRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, minHeight: 56 },
  checkbox: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: colors.mist, alignItems: 'center', justifyContent: 'center' },
  radioRow: { flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: radius.card, borderWidth: 1, borderColor: colors.mist, marginBottom: 12 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.mist, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.ember },
  toggle: { width: 48, height: 28, borderRadius: 14, backgroundColor: colors.mist, padding: 2 },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.paper },
  segmented: { flexDirection: 'row', backgroundColor: colors.fog, borderRadius: radius.card, padding: 4 },
  segment: { flex: 1, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 9, borderWidth: 1, borderColor: 'transparent' },
  segmentActive: { backgroundColor: colors.paper, borderColor: colors.mist },
  sheet: { backgroundColor: colors.paper, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, padding: 16, paddingTop: 8, maxHeight: '90%', shadowColor: colors.abyss, shadowOpacity: 0.15, shadowRadius: 24, shadowOffset: { width: 0, height: -4 }, elevation: 16 },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.mist, alignSelf: 'center', marginBottom: 16 },
  kbBar: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', height: 44, paddingHorizontal: 16, backgroundColor: colors.fog, borderTopWidth: 1, borderTopColor: colors.mist },
  toast: { backgroundColor: colors.carbon, borderRadius: radius.card, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 16 },
});
