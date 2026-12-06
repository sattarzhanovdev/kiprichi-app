"use client";
import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "./api";

/** Простой загрузчик данных с перезапросом. */
export function useApi<T = any>(path: string | null, params?: Record<string, any>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(!!path);
  const key = JSON.stringify(params || {});
  const seq = useRef(0);
  const load = useCallback(async () => {
    if (!path) return;
    const my = ++seq.current;
    setLoading(true);
    try {
      const d = await api<T>(path, { params: JSON.parse(key) });
      if (my === seq.current) {
        setData(d);
        setError(null);
      }
    } catch (e: any) {
      if (my === seq.current) setError(e);
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, [path, key]);
  useEffect(() => {
    load();
  }, [load]);
  return { data, error, loading, reload: load, setData };
}

/** Курсорная пагинация DRF: {results, next, count}. */
export function usePaged<T = any>(path: string, params?: Record<string, any>) {
  const [items, setItems] = useState<T[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const key = JSON.stringify(params || {});
  const load = useCallback(async (cursor?: string) => {
    setLoading(true);
    try {
      const d = await api<any>(path, { params: { ...JSON.parse(key), cursor, page_size: 30 } });
      setItems((prev) => (cursor ? [...prev, ...d.results] : d.results));
      setNext(d.next);
      setCount(d.count ?? null);
      setError(null);
    } catch (e: any) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [path, key]);
  useEffect(() => {
    load();
  }, [load]);
  return { items, setItems, count, loading, error, more: next ? () => load(next) : null, reload: () => load() };
}

export function fmtDate(iso?: string | null, time = true) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", ...(time ? { hour: "2-digit", minute: "2-digit" } : {}) });
}

export function money(v?: number | string | null, cur = "KGS") {
  if (v === null || v === undefined || v === "") return "—";
  return `${Math.round(Number(v)).toLocaleString("ru-RU")} ${cur === "USD" ? "$" : "сом"}`;
}

export function ago(iso?: string | null) {
  if (!iso) return "—";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "только что";
  if (m < 60) return `${m} мин назад`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ч назад`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d} дн назад` : fmtDate(iso, false);
}

export function price(v?: number | string | null, cur = "USD") {
  if (v === null || v === undefined || v === "") return "—";
  const n = Math.round(Number(v)).toLocaleString("ru-RU");
  return cur === "USD" ? `$${n}` : `${n} сом`;
}

export const STAGES: Record<string, string> = {
  NEW: "Новый", FIRST_CONTACT: "Первый контакт", VIEWING: "Показ", NEGOTIATION: "Переговоры", WON: "Сделка", LOST: "Проигран",
};
export const STAGE_KEYS = Object.keys(STAGES);

export const SOURCE_TAG: Record<string, string> = {
  CATALOG_CALL: "Звонок", CATALOG_WHATSAPP: "WhatsApp", CATALOG_TELEGRAM: "Telegram", CATALOG_CHAT: "Чат", REELS: "Reels",
  REALTOR_REQUEST: "Подбор риелтора", MANUAL: "Вручную", RECOMMENDATION: "Рекомендация", COMPLEX_FORM: "Форма ЖК", EXCHANGE: "Биржа", catalog: "Каталог",
};

export const LISTING_STATUS: Record<string, [string, "warning" | "success" | "danger" | "neutral"]> = {
  DRAFT: ["Черновик", "neutral"], PENDING: ["На модерации", "warning"], PUBLISHED: ["Опубликовано", "success"],
  REJECTED: ["Отклонено", "danger"], PAUSED: ["Снято", "neutral"], ARCHIVED: ["В архиве", "neutral"],
};

export const ORG_ROLE: Record<string, string> = {
  OWNER: "Руководитель", MANAGER: "Менеджер", REALTOR: "Риелтор", ASSISTANT: "Ассистент", OBSERVER: "Наблюдатель",
};

/** Обезличенный запрос клиента одной строкой: «Покупка · Квартиры · 2к · до $80 000 · Октябрьский». */
export function requestLine(s: any) {
  if (!s) return "Параметры не указаны";
  const parts = [s.deal, s.category, s.rooms ? `${s.rooms}к` : null, s.area_min ? `от ${s.area_min} м²` : null,
    s.budget_max ? `до ${price(s.budget_max, s.currency || "USD")}` : null, s.city, ...(s.districts || [])].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Параметры не указаны";
}
