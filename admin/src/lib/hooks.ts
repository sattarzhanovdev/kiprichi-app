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
