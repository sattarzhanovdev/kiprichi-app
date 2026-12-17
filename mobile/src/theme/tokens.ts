import { Platform, type TextStyle } from 'react-native';

import { accent, accentPressed, accentTint } from './accent';

/** Дизайн-токены «Кирпичи» (ТЗ 6.2–6.3, по DESIGN.md с исправлениями). Магические цвета в экранах запрещены. */
export const colors = {
  ember: accent, // единственный акцент (по умолчанию фирменный оранжевый, меняется в настройках): primary-кнопка, активный таб, индикатор вкладки
  emberPressed: accentPressed,
  emberTint: accentTint,
  emberGlow: `${accent}40`, // заливка примерной области на карте
  abyss: '#000710',
  carbon: '#15191E',
  ink: '#000000',
  paper: '#FFFFFF',
  warmCanvas: '#F4F1ED',
  canvas: '#F4F1EC', // тёплая «бумага» макета — фон экранов
  line: '#D4CEC6', // тонкие обводки‑пилюли макета
  muted: '#8A847C', // вторичный текст макета
  warmTile: '#E9E3DB',
  fog: '#F3F3F7',
  mist: '#B9BBC6',
  steel: '#8B8D98',
  pewter: '#6F737B',
  graphite: '#60646C',
  danger: '#D92D20',
  dangerTint: '#FEF3F2',
  success: '#12B76A',
  successTint: '#ECFDF3',
  warning: '#B54708',
  warningTint: '#FFFAEB',
  track: '#2E3238', // трек прогресса на carbon-плашке (R-01)
  overlay: 'rgba(0,7,16,0.4)',
  scrimSoft: 'rgba(0,7,16,0.25)', // градиент под подписью Reels
  scrimStrong: 'rgba(0,7,16,0.7)',
  glass: 'rgba(255,255,255,0.8)',
} as const;

// Скругления по APPLE-STYLE.md: крупные карточки 20–28, кнопки — пилюли.
export const radius = { tag: 8, card: 20, input: 14, button: 999, sheet: 28, avatar: 999 } as const;
export const space = { 4: 4, 8: 8, 12: 12, 16: 16, 24: 24, 32: 32, 48: 48 } as const;

export const font = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
} as const;

/** Основной шрифт — Gilroy (заголовки, цены, основной текст). Каждому весу — свой файл. */
export const gilroy = {
  300: 'Gilroy-Light',
  400: 'Gilroy-Regular',
  500: 'Gilroy-Medium',
  600: 'Gilroy-Semibold',
  700: 'Gilroy-Bold',
  800: 'Gilroy-Extrabold',
} as const;
export const gilroyFiles = {
  'Gilroy-Light': require('../../assets/fonts/gilroy/Gilroy-Light_0.ttf'),
  'Gilroy-Regular': require('../../assets/fonts/gilroy/Gilroy-Regular_0.ttf'),
  'Gilroy-Medium': require('../../assets/fonts/gilroy/Gilroy-Medium_0.ttf'),
  'Gilroy-Semibold': require('../../assets/fonts/gilroy/Gilroy-Semibold_0.ttf'),
  'Gilroy-Bold': require('../../assets/fonts/gilroy/Gilroy-Bold_0.ttf'),
  'Gilroy-Extrabold': require('../../assets/fonts/gilroy/Gilroy-Extrabold_0.ttf'),
};
const GILROY = new Set<string>(Object.values(gilroy));
export const isGilroy = (family?: string) => !!family && GILROY.has(family);
/** Файл Gilroy под нужный вес: у кастомного шрифта fontWeight сам начертание не выбирает. */
export const gilroyFor = (weight?: TextStyle['fontWeight']) => {
  const w = Number(weight === 'bold' ? 700 : weight === 'normal' || !weight ? 400 : weight);
  const keys = Object.keys(gilroy).map(Number);
  const near = keys.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a), 400);
  return gilroy[near as keyof typeof gilroy];
};

/**
 * Шкала текста. Основной шрифт — Gilroy (display…body), второстепенный — системный SF Pro (bodySm, caption, micro).
 * Элементы ритма — по APPLE-STYLE.md: заголовки 600, у SF Pro отрицательный трекинг (только iOS); у Gilroy трекинг 0.
 */
const ios = Platform.OS === 'ios';
const style = (fontSize: number, lineHeight: number, fontWeight: TextStyle['fontWeight'], tracking: number, color: string) =>
  ({ fontSize, lineHeight, fontWeight, letterSpacing: ios ? tracking : 0, color });
const primary = (fontSize: number, lineHeight: number, fontWeight: TextStyle['fontWeight'], color: string) =>
  ({ fontSize, lineHeight, fontWeight, fontFamily: gilroyFor(fontWeight), letterSpacing: 0, color });
export const type = {
  display: primary(28, 34, '600', colors.ink), // крупный заголовок экрана
  title: primary(22, 28, '600', colors.ink), // заголовок секции
  heading: primary(20, 25, '600', colors.ink),
  subheading: primary(17, 22, '600', colors.ink),
  body: primary(16, 22, '400', colors.ink),
  bodySm: style(14, 19, '400', -0.22, colors.graphite), // второстепенный — SF Pro
  caption: style(12, 16, '400', -0.12, colors.pewter),
  micro: style(11, 13, '500', -0.1, colors.steel),
};

export type TypeVariant = keyof typeof type;

/**
 * Стили текста для TextInput: без lineHeight — на iOS он сдвигает текст однострочного поля вниз.
 * Высоту поля задаёт контейнер, текст центрируется по вертикали.
 */
const noLine = <S extends { lineHeight: number }>({ lineHeight: _lh, ...rest }: S) => rest;
export const inputType = {
  body: { ...noLine(type.body), paddingVertical: 0, includeFontPadding: false },
  bodySm: { ...noLine(type.bodySm), paddingVertical: 0, includeFontPadding: false, color: colors.ink },
} as const;
