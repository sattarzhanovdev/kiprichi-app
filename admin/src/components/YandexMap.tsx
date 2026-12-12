"use client";
/** Карта на Яндекс Картах (JS API 2.1): кластеры, маркеры-цены и карточка выбранного объекта поверх карты. */
import { ReactNode, useEffect, useRef, useState } from "react";

import type { MapPoint } from "./TileMap";

/* eslint-disable @typescript-eslint/no-explicit-any -- у JS API 2.1 нет типов */
type YMaps = any;

const BISHKEK: [number, number] = [42.8746, 74.5698];
const DEFAULT_COLOR = "#e98936";

let loader: Promise<YMaps> | null = null;

/** Загружает JS API один раз на страницу. Ошибка загрузки или ключа — reject, и карта уходит на запасной вариант. */
export function loadYandex(key: string): Promise<YMaps> {
  if (loader) return loader;
  loader = new Promise((resolve, reject) => {
    const w = window as any;
    const done = () => w.ymaps.ready(() => resolve(w.ymaps), (e: unknown) => reject(e));
    if (w.ymaps) return done();
    const s = document.createElement("script");
    s.src = `https://api-maps.yandex.ru/2.1/?lang=ru_RU${key ? `&apikey=${encodeURIComponent(key)}` : ""}`;
    s.async = true;
    s.onload = () => (w.ymaps ? done() : reject(new Error("ymaps не загрузился")));
    s.onerror = () => reject(new Error("ymaps не загрузился"));
    document.head.appendChild(s);
    setTimeout(() => reject(new Error("ymaps: таймаут")), 15000);
  });
  loader.catch(() => {
    loader = null;
  });
  return loader;
}

export function YandexMap({ ymaps, points, selected, onSelect, height = 600, renderPopup, fitKey }: {
  ymaps: YMaps; points: MapPoint[]; selected?: string | null; onSelect?: (id: string | null) => void; height?: number | string;
  renderPopup?: (id: string) => ReactNode; fitKey?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const clusterer = useRef<any>(null);
  const layouts = useRef<{ pin: any; pinOn: any } | null>(null);
  const marks = useRef(new Map<string, any>());
  const fitted = useRef<string | null>(null);
  const onSelectRef = useRef(onSelect);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // Карта, кластеризатор и шаблоны маркеров — один раз.
  useEffect(() => {
    if (!box.current) return;
    const m = new ymaps.Map(box.current, { center: BISHKEK, zoom: 12, controls: ["zoomControl"] }, {
      suppressMapOpenBlock: true, yandexMapDisablePoiInteractivity: true,
    });
    m.controls.get("zoomControl").options.set({ size: "small", position: { right: 12, top: 12 } });
    const T = ymaps.templateLayoutFactory;
    const pin = (on: boolean) => T.createClass(
      `<div class="kp-pin${on ? " kp-pin-on" : ""}" style="${on ? "" : "background:$[properties.color]"}">{{ properties.label }}</div>`,
    );
    layouts.current = { pin: pin(false), pinOn: pin(true) };
    const cluster = T.createClass(
      '<div class="kp-cluster" style="width:40px;height:40px;transform:translate(-50%,-50%)">{{ properties.geoObjects.length }}</div>',
    );
    const c = new ymaps.Clusterer({
      clusterIconLayout: cluster, clusterIconShape: { type: "Circle", coordinates: [0, 0], radius: 20 },
      gridSize: 80, groupByCoordinates: false, clusterDisableClickZoom: false, hasBalloon: false, hasHint: false,
    });
    m.geoObjects.add(c);
    m.events.add("click", () => onSelectRef.current?.(null));
    map.current = m;
    clusterer.current = c;
    setReady(true);
    return () => {
      m.destroy();
      map.current = null;
      clusterer.current = null;
    };
  }, [ymaps]);

  // Маркеры: пересоздаём при смене набора точек.
  useEffect(() => {
    if (!ready || !map.current) return;
    const c = clusterer.current;
    c.removeAll();
    marks.current.clear();
    const list = points.map((p) => {
      const pm = new ymaps.Placemark([p.lat, p.lng], { label: p.label, color: p.color || DEFAULT_COLOR }, {
        iconLayout: p.id === selected ? layouts.current!.pinOn : layouts.current!.pin,
        iconShape: { type: "Rectangle", coordinates: [[-44, -30], [44, 0]] },
        zIndex: p.id === selected ? 1000 : 0, hasBalloon: false, hasHint: false,
      });
      pm.events.add("click", (e: any) => {
        e.stopPropagation();
        onSelectRef.current?.(p.id);
      });
      marks.current.set(p.id, pm);
      return pm;
    });
    c.add(list);
    const key = fitKey ?? "init";
    if (fitted.current !== key && points.length) {
      fitted.current = key;
      if (points.length === 1) map.current.setCenter([points[0].lat, points[0].lng], 15);
      else map.current.setBounds(c.getBounds(), { checkZoomRange: true, zoomMargin: 40 }).then(() => {
        if (map.current && map.current.getZoom() > 15) map.current.setZoom(15);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, points, fitKey]);

  // Выбранный объект: подсветка маркера и плавный перелёт к нему (с раскрытием кластера).
  const prevSel = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || !map.current) return;
    const prev = prevSel.current ? marks.current.get(prevSel.current) : null;
    prev?.options.set({ iconLayout: layouts.current!.pin, zIndex: 0 });
    prevSel.current = selected || null;
    const cur = selected ? marks.current.get(selected) : null;
    if (!cur) return;
    cur.options.set({ iconLayout: layouts.current!.pinOn, zIndex: 1000 });
    const coords = cur.geometry.getCoordinates();
    const clustered = clusterer.current.getObjectState(cur)?.isClustered;
    map.current.setCenter(coords, clustered ? Math.max(map.current.getZoom(), 16) : map.current.getZoom(), { duration: 300 });
  }, [ready, selected, points]);

  // Пересчёт размеров, если контейнер изменился.
  useEffect(() => {
    if (!ready || !box.current) return;
    const ro = new ResizeObserver(() => map.current?.container.fitToViewport());
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [ready]);

  return (
    <div className="relative overflow-hidden rounded-card border border-line-soft bg-canvas" style={{ height }}>
      <div ref={box} className="kp-ymap h-full w-full" />
      {selected && renderPopup ? (
        <div className="absolute left-3 top-3 z-10 w-[280px] animate-pop">
          <button onClick={() => onSelect?.(null)} aria-label="Закрыть"
            className="absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-carbon/45 text-white backdrop-blur-md transition-colors hover:bg-carbon/65">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
          {renderPopup(selected)}
        </div>
      ) : null}
    </div>
  );
}
