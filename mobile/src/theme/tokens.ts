/** Дизайн-токены «Кирпичи» (ТЗ 6.2–6.3, по DESIGN.md с исправлениями). Магические цвета в экранах запрещены. */
export const colors = {
  ember: '#FF5900', // единственный акцент: primary-кнопка, активный таб, индикатор вкладки
  emberPressed: '#E04E00',
  emberTint: '#FFF1EA',
  abyss: '#000710',
  carbon: '#15191E',
  ink: '#000000',
  paper: '#FFFFFF',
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
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
} as const;

/** Мобильная шкала (ТЗ 6.3). letterSpacing = size × em. */
export const type = {
  display: { fontSize: 32, lineHeight: 36, fontFamily: font.semibold, letterSpacing: -0.8, color: colors.ink },
  title: { fontSize: 24, lineHeight: 32, fontFamily: font.semibold, letterSpacing: -0.24, color: colors.ink },
  heading: { fontSize: 20, lineHeight: 28, fontFamily: font.semibold, letterSpacing: -0.2, color: colors.ink },
  subheading: { fontSize: 17, lineHeight: 24, fontFamily: font.medium, letterSpacing: -0.17, color: colors.ink },
  body: { fontSize: 16, lineHeight: 24, fontFamily: font.regular, letterSpacing: -0.16, color: colors.ink },
  bodySm: { fontSize: 14, lineHeight: 20, fontFamily: font.regular, letterSpacing: -0.14, color: colors.graphite },
  caption: { fontSize: 12, lineHeight: 18, fontFamily: font.medium, letterSpacing: -0.12, color: colors.pewter },
  micro: { fontSize: 10, lineHeight: 14, fontFamily: font.semibold, letterSpacing: 0, color: colors.steel },
} as const;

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
