export function num(v: number | string | null | undefined) {
  if (v === null || v === undefined || v === '') return '';
  const n = Math.round(Number(v));
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export const CUR: Record<string, string> = { USD: '$', KGS: 'сом' };

export function money(v: number | string | null | undefined, currency = 'USD') {
  if (v === null || v === undefined) return '';
  return `${num(v)} ${CUR[currency] ?? currency}`;
}

export function params(l: { rooms?: number | null; area?: string | number | null; floor?: number | null; floors_total?: number | null; category_code?: string | null }) {
  const out: string[] = [];
  if (l.rooms) out.push(`${l.rooms} комн`);
  if (l.area) out.push(`${Number(l.area).toString().replace('.', ',')} м²`);
  if (l.floor && l.floors_total) out.push(`${l.floor}/${l.floors_total} эт`);
  return out.join(' · ');
}

export function ago(iso?: string | null) {
  if (!iso) return '';
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'сейчас';
  if (diff < 3600) return `${Math.floor(diff / 60)} мин`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} ч`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} дн`;
  return date(iso);
}

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'нояб', 'дек'];

export function date(iso?: string | null, withYear = false) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${withYear ? ' ' + d.getFullYear() : ''}`;
}

export function dmy(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (x: number) => x.toString().padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
}

export function time(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
}

export function initials(name?: string | null) {
  return (name || '?').split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
}

export function formatPhone(p?: string | null) {
  if (!p) return '';
  const d = p.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('996')) return `+996 ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9)}`;
  return p;
}

export function pct(cur: number, prev: number) {
  if (!prev) return cur ? { text: `+${cur}`, tone: 'up' as const } : { text: 'без изменений', tone: 'flat' as const };
  const d = Math.round(((cur - prev) / prev) * 100);
  if (d === 0) return { text: 'без изменений', tone: 'flat' as const };
  return { text: `${d > 0 ? '+' : ''}${d}%`, tone: d > 0 ? ('up' as const) : ('down' as const) };
}

export const STAGES: Record<string, string> = {
  NEW: 'Новый',
  FIRST_CONTACT: 'Первый контакт',
  VIEWING: 'Показ',
  NEGOTIATION: 'Переговоры',
  WON: 'Сделка',
  LOST: 'Проигран',
};

export const LISTING_STATUS: Record<string, { label: string; tone: 'warning' | 'success' | 'danger' | 'neutral' }> = {
  DRAFT: { label: 'Черновик', tone: 'neutral' },
  PENDING: { label: 'На модерации', tone: 'warning' },
  PUBLISHED: { label: 'Опубликовано', tone: 'success' },
  REJECTED: { label: 'Отклонено', tone: 'danger' },
  PAUSED: { label: 'Снято', tone: 'neutral' },
  ARCHIVED: { label: 'В архиве', tone: 'neutral' },
};

export const QUEST_STATUS: Record<string, { label: string; tone: 'neutral' | 'warning' | 'success' | 'danger' }> = {
  AVAILABLE: { label: 'Доступно', tone: 'neutral' },
  IN_PROGRESS: { label: 'В процессе', tone: 'neutral' },
  ON_REVIEW: { label: 'На проверке', tone: 'warning' },
  DONE: { label: 'Выполнено', tone: 'success' },
  REJECTED: { label: 'Отклонено', tone: 'danger' },
};


/** Короткая цена для меток на карте: 450 тыс $, 78,5 тыс $, 3 млн сом, 1,25 млн $. */
export function compactMoney(v: number | string | null | undefined, currency = 'USD') {
  const n = Number(v);
  if (!isFinite(n)) return '';
  const cur = CUR[currency] ?? currency;
  const fmt = (x: number, digits: number) => {
    const s = x.toFixed(digits).replace(/\.?0+$/, '').replace('.', ',');
    return s;
  };
  if (n >= 1_000_000) return `${fmt(n / 1_000_000, n >= 10_000_000 ? 1 : 2)} млн ${cur}`;
  if (n >= 1_000) return `${fmt(n / 1_000, n >= 100_000 ? 0 : 1)} тыс ${cur}`;
  return `${num(n)} ${cur}`;
}

/** Русское склонение: plural(2, ['сотрудник', 'сотрудника', 'сотрудников']) → «сотрудника». */
export function plural(n: number, forms: [string, string, string]) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b === 1) return forms[0];
  if (b >= 2 && b <= 4) return forms[1];
  return forms[2];
}
