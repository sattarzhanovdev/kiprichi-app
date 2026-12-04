import { create } from 'zustand';

export type Filters = {
  deal?: 'SALE' | 'RENT';
  category?: string;
  district?: string[];
  price_min?: string;
  price_max?: string;
  currency?: 'USD' | 'KGS';
  rooms?: string[];
  area_min?: string;
  area_max?: string;
  floor_not_first?: boolean;
  floor_not_last?: boolean;
  renovation?: string[];
  building_type?: string[];
  author_type?: string[];
  has_video?: boolean;
  verified?: boolean;
  published_since?: string;
  q?: string;
  sort?: string;
  complex?: string;
};

type S = {
  filters: Filters;
  set: (f: Partial<Filters>) => void;
  replace: (f: Filters) => void;
  reset: () => void;
};

export const useSearch = create<S>((set) => ({
  filters: { deal: 'SALE' },
  set: (f) => set((s) => ({ filters: { ...s.filters, ...f } })),
  replace: (f) => set({ filters: f }),
  reset: () => set((s) => ({ filters: { deal: s.filters.deal } })),
}));

/** Параметры запроса к /catalog/listings/ (массивы — через запятую). */
export function toQuery(f: Filters, cityId?: string | null) {
  const q: Record<string, string> = {};
  Object.entries(f).forEach(([k, v]) => {
    if (v === undefined || v === '' || v === false || (Array.isArray(v) && !v.length)) return;
    q[k] = Array.isArray(v) ? v.join(',') : String(v === true ? 1 : v);
  });
  if (cityId) q.city = cityId;
  return q;
}

export function filtersCount(f: Filters) {
  const skip = ['deal', 'sort', 'q', 'currency', 'category'];
  return Object.entries(f).filter(([k, v]) => !skip.includes(k) && v !== undefined && v !== '' && v !== false && !(Array.isArray(v) && !v.length)).length;
}

export function describe(f: Filters, cats: Record<string, string> = {}) {
  const parts = [f.deal === 'RENT' ? 'Снять' : 'Купить'];
  if (f.category) parts.push(cats[f.category] || f.category);
  if (f.rooms?.length) parts.push(`${f.rooms.join(', ')} комн.`);
  if (f.price_max) parts.push(`до ${f.price_max} ${f.currency === 'KGS' ? 'сом' : '$'}`);
  if (f.q) parts.push(f.q);
  return parts.join(' · ');
}
