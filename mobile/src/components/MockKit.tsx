import { Image } from 'expo-image';
import { ArrowUpRight, Bell, Check, ChevronDown, LucideIcon, MessageSquare, Plus } from 'lucide-react-native';
import React, { ReactNode } from 'react';
import { ScrollView, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { ChatBadge } from '@/components/ChatNotifications';
import { mock, MockIllustration } from '@/components/Mockup';
import { Avatar, T } from '@/components/ui';
import { colors } from '@/theme/tokens';
import { Pressable } from './Pressable';

/**
 * Кит экранов в стиле макета «Кирпичи» (папка «прошлый макет»):
 * тёплая бумага, тонкие обводки‑пилюли, объёмные 3D‑иконки вместо плоских.
 */

// Цветные чипы макета карточки объекта («Собственник», «Цена ниже рыночной», «Красная книга»).
export const tone = {
  accent: { bg: mock.tint, fg: mock.accent },
  blue: { bg: '#DDE8F8', fg: '#4A86D8' },
  green: { bg: '#E2F2DA', fg: '#5DAA4B' },
  red: { bg: '#F8DCDC', fg: '#D9534F' },
  muted: { bg: mock.track, fg: mock.muted },
} as const;
export type Tone = keyof typeof tone;

// ---------- 3D‑иконки ----------
// Кропы из иллюстраций макета (координаты в системе 365×790).
const crops = {
  building: ['homes', [12, 73, 62, 62]],
  plan: ['homes', [97, 73, 62, 62]],
  plans: ['homes', [182, 73, 62, 62]],
  house: ['homes', [266, 73, 62, 62]],
  studio: ['homes', [58, 158, 62, 62]],
  terrace: ['homes', [228, 158, 62, 62]],
  duplex: ['homes', [12, 243, 62, 62]],
  villa: ['homes', [97, 243, 62, 62]],
  cottage: ['homes', [182, 243, 62, 62]],
  chalet: ['homes', [266, 243, 62, 62]],
  manor: ['homes', [58, 328, 62, 62]],
  office: ['homes', [143, 328, 62, 62]],
  shop: ['homes', [228, 328, 62, 62]],
  warehouse: ['realtors', [246, 210, 74, 74]],
  garden: ['realtors', [142, 210, 74, 74]],
  man: ['realtors', [91, 305, 78, 78]],
  woman: ['realtors', [193, 305, 78, 78]],
} as const;

const shortcuts = {
  bricks: require('../../assets/home-shortcuts/bricks.png'),
  rooms: require('../../assets/home-shortcuts/b2b.png'),
  blocks: require('../../assets/home-shortcuts/profile.png'),
  folders: require('../../assets/home-shortcuts/realtor.png'),
} as const;

export type ArtName = keyof typeof crops | keyof typeof shortcuts;

/** Объёмная иконка макета. Портреты (man/woman) уже на мятном фоне. */
export function Art({ name, size = 56, style }: { name: ArtName; size?: number; style?: StyleProp<ViewStyle> }) {
  if (name in shortcuts) {
    return (
      <View aria-hidden pointerEvents="none" style={[{ width: size, height: size, overflow: 'hidden' }, style]}>
        <Image source={shortcuts[name as keyof typeof shortcuts]} contentFit="contain"
          style={{ position: 'absolute', width: size * 1.5, height: size, left: -size * 0.25 }} />
      </View>
    );
  }
  const [asset, crop] = crops[name as keyof typeof crops];
  const portrait = name === 'man' || name === 'woman';
  return <MockIllustration asset={asset} crop={crop} style={[{ width: size, height: size, borderRadius: portrait ? size * 0.18 : 0 }, style]} />;
}

/** Белая плитка с 3D‑иконкой, как в ряду «Профиль · B2B · Личный риелтор · Промокоды». */
export function ArtTile({ name, size = 64, style }: { name: ArtName; size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[st.artTile, { width: size, height: size, borderRadius: size * 0.2 }, style]}>
      <Art name={name} size={size * 0.86} />
    </View>
  );
}

// ---------- Кнопки ----------
/** Круглая кнопка‑обводка (колокольчик, фильтр, «назад» в макете). */
export function CircleButton({ icon: Icon, onPress, label, accent, filled, size = 36, dot, children }: {
  icon?: LucideIcon; onPress?: () => void; label: string; accent?: boolean; filled?: boolean; size?: number; dot?: boolean; children?: ReactNode;
}) {
  const color = filled ? colors.paper : accent ? mock.accent : mock.muted;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={({ pressed }) => [st.circle, { width: size, height: size, borderRadius: size / 2 },
        accent && { borderColor: mock.accent }, filled && { backgroundColor: mock.accent, borderColor: mock.accent },
        pressed && { opacity: 0.6 }]}>
      {Icon ? <Icon size={size * 0.48} color={color} strokeWidth={1.7} /> : null}
      {children}
      {dot ? <View style={st.dot} /> : null}
    </Pressable>
  );
}

/** Плавающая кнопка «+» в тон макета. */
export function Fab({ onPress, label, bottom = 20 }: { onPress: () => void; label: string; bottom?: number }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [st.fab, { bottom }, pressed && { transform: [{ scale: 0.96 }] }]}>
      <Plus color={colors.paper} size={26} strokeWidth={2} />
    </Pressable>
  );
}

/** Круглый чекбокс задачи. */
export function RoundCheck({ checked, onPress }: { checked: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked }}
      style={[st.check, checked && { backgroundColor: mock.accent, borderColor: mock.accent }]}>
      {checked ? <Check color={colors.paper} size={15} strokeWidth={3} /> : null}
    </Pressable>
  );
}

// ---------- Текстовые элементы ----------
export function Chip({ label, t = 'muted', icon: Icon }: { label: string; t?: Tone; icon?: LucideIcon }) {
  const c = tone[t];
  return (
    <View style={[st.chip, { backgroundColor: c.bg }]}>
      {Icon ? <Icon size={13} color={c.fg} strokeWidth={1.8} /> : null}
      <T v="caption" weight={600} color={c.fg} numberOfLines={1}>{label}</T>
    </View>
  );
}

/** Заголовок блока как «Ваши объявления … Все». */
export function BlockTitle({ title, action, onAction, style, caption }: {
  title: string; action?: string; onAction?: () => void; style?: StyleProp<ViewStyle>; caption?: string;
}) {
  return (
    <View style={[st.blockTitle, style]}>
      <View style={{ flex: 1 }}>
        <T v="title" style={{ fontSize: 20, lineHeight: 26 }}>{title}</T>
        {caption ? <T v="caption" color={mock.muted}>{caption}</T> : null}
      </View>
      {action ? <Pressable onPress={onAction} hitSlop={8}><T v="body" weight={500} color={mock.accent}>{action}</T></Pressable> : null}
    </View>
  );
}

export function Hairline({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: mock.line }, style]} />;
}

/** Табы‑пилюли (как «Новостройки / Комната / Коммерция»). */
export function PillTabs<K extends string>({ value, items, onChange, style }: {
  value: K; items: { key: K; label: string; count?: number }[]; onChange: (k: K) => void; style?: StyleProp<ViewStyle>;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[{ flexGrow: 0, flexShrink: 0, minHeight: 44 }, style]}
      contentContainerStyle={{ paddingHorizontal: 20, gap: 8, paddingVertical: 4, alignItems: 'center' }}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable key={it.key} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(it.key)}
            style={[st.pill, on && st.pillOn]}>
            <T v="bodySm" weight={500} color={on ? mock.accent : mock.muted}>{it.label}</T>
            {it.count ? <View style={[st.count, on && { backgroundColor: mock.accent }]}>
              <T v="micro" color={on ? colors.paper : mock.muted}>{it.count > 99 ? '99+' : String(it.count)}</T>
            </View> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

// ---------- Карточки ----------
export function Panel({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress) {
    return <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [st.panel, style, pressed && { opacity: 0.8 }]}>{children}</Pressable>;
  }
  return <View style={[st.panel, style]}>{children}</View>;
}

/** Строка‑переход: 3D‑иконка, текст, стрелка ↗ в кружке. */
export function NavRow({ art, title, detail, onPress, badge }: {
  art: ArtName; title: string; detail?: string; onPress: () => void; badge?: number;
}) {
  return (
    <Panel onPress={onPress} style={st.navRow}>
      <ArtTile name={art} size={52} style={{ backgroundColor: mock.paper }} />
      <View style={{ flex: 1 }}>
        <T v="body" weight={600} color={colors.ink} numberOfLines={1}>{title}</T>
        {detail ? <T v="caption" color={mock.muted} numberOfLines={2}>{detail}</T> : null}
      </View>
      {badge ? <View style={st.badge}><T v="micro" color={colors.paper}>{String(badge)}</T></View> : null}
      <View style={st.arrow}><ArrowUpRight size={14} color={mock.muted} /></View>
    </Panel>
  );
}

/** Квадратная плитка‑ярлык: подпись сверху, 3D‑иконка снизу. */
export function ShortcutTile({ art, title, onPress }: { art: ArtName; title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [st.shortcut, pressed && { opacity: 0.8 }]}>
      <T v="micro" weight={600} color={colors.ink} numberOfLines={2} style={{ minHeight: 26 }}>{title}</T>
      <Art name={art} size={art === 'man' || art === 'woman' ? 56 : 66} style={{ alignSelf: 'flex-end', marginRight: -7, marginBottom: art === 'man' || art === 'woman' ? 0 : -8 }} />
    </Pressable>
  );
}

/** Метрика: число, подпись и изменение. */
export function StatCard({ label, value, delta, deltaTone = 'muted', art, style }: {
  label: string; value: ReactNode; delta?: string; deltaTone?: Tone; art?: ArtName; style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[st.stat, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <T v="caption" color={mock.muted} style={{ flex: 1 }}>{label}</T>
        {art ? <Art name={art} size={34} style={{ marginTop: -6, marginRight: -4 }} /> : null}
      </View>
      {typeof value === 'string' || typeof value === 'number'
        ? <T v="display" style={{ fontSize: 30, lineHeight: 36, marginTop: 2, fontVariant: ['tabular-nums'] }}>{value}</T>
        : value}
      {delta ? <View style={{ marginTop: 6 }}><Chip label={delta} t={deltaTone} /></View> : null}
    </View>
  );
}

/** Пустое состояние с 3D‑иллюстрацией. */
export function ArtEmpty({ art, title, text, action, onAction }: {
  art: ArtName; title: string; text?: string; action?: string; onAction?: () => void;
}) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 40, paddingHorizontal: 28 }}>
      <ArtTile name={art} size={96} />
      <T v="heading" center style={{ marginTop: 18 }}>{title}</T>
      {text ? <T v="bodySm" center color={mock.muted} style={{ marginTop: 6 }}>{text}</T> : null}
      {action ? <Pressable accessibilityRole="button" onPress={onAction} style={[st.pill, { marginTop: 18, paddingHorizontal: 20 }]}>
        <T v="bodySm" weight={600} color={mock.muted}>{action}</T><ArrowUpRight size={14} color={mock.muted} />
      </Pressable> : null}
    </View>
  );
}

// ---------- Шапки ----------
/** Шапка кабинета как на главной: аватар | подпись и кабинет ⌄, сообщения, колокольчик. */
export function CabinetHeader({ name, avatar, caption, title, onSwitch, onMessages, messages = 0, onBell, unread }: {
  name?: string; avatar?: string | null; caption: string; title: string; onSwitch: () => void;
  onMessages?: () => void; messages?: number; onBell: () => void; unread?: boolean;
}) {
  return (
    <View style={st.header}>
      <Pressable onPress={onSwitch} style={[st.row, { flex: 1, minWidth: 0 }]} accessibilityRole="button" accessibilityLabel="Сменить кабинет">
        <Avatar name={name} uri={avatar} size={42} />
        <View style={st.headerText}>
          <T v="caption" color={mock.muted} numberOfLines={1}>{caption}</T>
          <View style={st.row}>
            <T v="bodySm" weight={600} color={colors.ink} numberOfLines={1} style={{ flexShrink: 1 }}>{title}</T>
            <ChevronDown size={15} color={mock.muted} style={{ marginLeft: 3 }} />
          </View>
        </View>
      </Pressable>
      {onMessages ? (
        <Pressable onPress={onMessages} style={st.headerIcon} accessibilityLabel="Сообщения">
          <MessageSquare color={colors.ink} size={22} strokeWidth={1.6} />
          <View style={{ position: 'absolute', top: 0, right: 0 }}><ChatBadge count={messages} /></View>
        </Pressable>
      ) : null}
      <CircleButton icon={Bell} accent label="Уведомления" onPress={onBell} dot={unread} size={34} />
    </View>
  );
}

/** Шапка вкладки: крупный заголовок + действие‑кружок. */
export function TabHeader({ title, caption, onAdd, addLabel, right }: {
  title: string; caption?: string; onAdd?: () => void; addLabel?: string; right?: ReactNode;
}) {
  return (
    <View style={st.tabHeader}>
      <View style={{ flex: 1 }}>
        {caption ? <T v="caption" color={mock.muted}>{caption}</T> : null}
        <T v="display" style={{ fontSize: 30, lineHeight: 36 }}>{title}</T>
      </View>
      {right}
      {onAdd ? <CircleButton icon={Plus} filled size={40} label={addLabel || 'Добавить'} onPress={onAdd} /> : null}
    </View>
  );
}

const shadow = { shadowColor: '#5B4A36', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2 };

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  artTile: { backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', ...shadow },
  circle: { borderWidth: StyleSheet.hairlineWidth, borderColor: mock.line, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 1, right: 1, width: 8, height: 8, borderRadius: 4, backgroundColor: mock.accent, borderWidth: 1.5, borderColor: mock.paper },
  fab: { position: 'absolute', right: 20, width: 56, height: 56, borderRadius: 28, backgroundColor: mock.accent, alignItems: 'center', justifyContent: 'center',
    shadowColor: mock.accent, shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.2, borderColor: mock.line, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  blockTitle: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 28, marginBottom: 12 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 16, borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth, borderColor: mock.line },
  pillOn: { backgroundColor: mock.tint, borderColor: mock.tint },
  count: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: mock.track, alignItems: 'center', justifyContent: 'center' },
  panel: { backgroundColor: colors.paper, borderRadius: 14, ...shadow },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingRight: 14, marginBottom: 8 },
  arrow: { width: 26, height: 26, borderRadius: 13, borderWidth: StyleSheet.hairlineWidth, borderColor: mock.line, alignItems: 'center', justifyContent: 'center' },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: mock.accent, alignItems: 'center', justifyContent: 'center' },
  shortcut: { flex: 1, minWidth: 0, height: 92, borderRadius: 12, backgroundColor: colors.paper, padding: 7, paddingBottom: 0, overflow: 'hidden', justifyContent: 'space-between', ...shadow },
  stat: { flex: 1, minWidth: '46%', backgroundColor: colors.paper, borderRadius: 14, padding: 14, ...shadow },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 51 },
  headerText: { marginLeft: 9, borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: mock.line, paddingLeft: 8, flexShrink: 1 },
  headerIcon: { width: 36, height: 40, alignItems: 'center', justifyContent: 'center' },
  tabHeader: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14 },
});
