import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Цветовая гамма (Настройки → Оформление). Фирменный оранжевый — по умолчанию.
 * Стили экранов создаются один раз при загрузке, поэтому цвет читаем синхронно на старте,
 * а после выбора приложение перезапускается.
 */
export const DEFAULT_ACCENT = '#E98936';
/** Четыре цвета из макета. */
export const ACCENTS = [
  { name: 'Оранжевый', value: DEFAULT_ACCENT },
  { name: 'Фиолетовый', value: '#7A2BE2' },
  { name: 'Зелёный', value: '#1E9E3A' },
  { name: 'Синий', value: '#1B4FC4' },
] as const;
/** «Выбрать свой»: палитра, на которой белый текст кнопок остаётся читаемым. */
export const MORE_ACCENTS = [
  { name: 'Красный', value: '#D23B3B' },
  { name: 'Малиновый', value: '#C42A6B' },
  { name: 'Сливовый', value: '#8E3B8C' },
  { name: 'Индиго', value: '#4B45C6' },
  { name: 'Голубой', value: '#1779BA' },
  { name: 'Бирюзовый', value: '#0F8B8D' },
  { name: 'Оливковый', value: '#6B7F1E' },
  { name: 'Коричневый', value: '#8A5A3C' },
] as const;

const KEY = 'accent';

function read() {
  if (Platform.OS === 'web') return DEFAULT_ACCENT;
  try {
    const saved = SecureStore.getItem(KEY);
    return saved && /^#[0-9A-F]{6}$/i.test(saved) ? saved : DEFAULT_ACCENT;
  } catch { // хранилище недоступно, например телефон ещё не разблокировали после перезагрузки
    return DEFAULT_ACCENT;
  }
}

export const accent = read();

export function saveAccent(value: string) {
  SecureStore.setItem(KEY, value);
}

const mix = (hex: string, target: number, share: number) => '#' + [1, 3, 5]
  .map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - share) + target * share).toString(16).padStart(2, '0'))
  .join('').toUpperCase();

/** Оттенки: у фирменного — ровно из макета, у остальных считаем. */
export const accentPressed = accent === DEFAULT_ACCENT ? '#D47522' : mix(accent, 0, 0.14);
export const accentTint = accent === DEFAULT_ACCENT ? '#F8E0CB' : mix(accent, 255, 0.8);
