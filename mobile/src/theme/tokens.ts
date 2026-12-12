import { Platform, type TextStyle } from 'react-native';

/** Дизайн-токены «Кирпичи» (ТЗ 6.2–6.3, по DESIGN.md с исправлениями). Магические цвета в экранах запрещены. */
export const colors = {
  ember: '#E98936', // единственный акцент (макет): primary-кнопка, активный таб, индикатор вкладки
  emberPressed: '#D47522',
  emberTint: '#F8E0CB',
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

export const radius = { tag: 6, card: 12, input: 12, button: 12, sheet: 16, avatar: 999 } as const;
export const space = { 4: 4, 8: 8, 12: 12, 16: 16, 24: 24, 32: 32, 48: 48 } as const;

export const font = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
} as const;

/**
 * Шкала текста по Apple HIG (iOS text styles). На iOS — системный SF Pro (его веса и оптика),
 * трекинг из таблицы Apple; на Android — системный шрифт без трекинга.
 */
const ios = Platform.OS === 'ios';
const style = (fontSize: number, lineHeight: number, fontWeight: TextStyle['fontWeight'], tracking: number, color: string) =>
  ({ fontSize, lineHeight, fontWeight, letterSpacing: ios ? tracking : 0, color });
export const type = {
  display: style(28, 34, '700', 0.36, colors.ink), // Title 1, bold
  title: style(22, 28, '700', 0.35, colors.ink), // Title 2, bold — заголовки секций
  heading: style(20, 25, '600', 0.38, colors.ink), // Title 3
  subheading: style(17, 22, '600', -0.41, colors.ink), // Headline
  body: style(16, 21, '400', -0.32, colors.ink), // Callout
  bodySm: style(15, 20, '400', -0.24, colors.graphite), // Subheadline
  caption: style(13, 18, '400', -0.08, colors.pewter), // Footnote
  micro: style(11, 13, '500', 0.07, colors.steel), // Caption 2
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
