"use client";
/** Карта на Leaflet: тайлы OpenStreetMap, плавный зум и перетаскивание, кластеры (leaflet.markercluster),
 *  маркеры-цены и всплывающая карточка, которую рисует React. */
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";

import type * as Leaflet from "leaflet";
import { ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type MapPoint = { id: string; lat: number; lng: number; label: string; color?: string };

const BISHKEK: [number, number] = [42.8746, 74.5698];
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function TileMap({ points, selected, onSelect, height = 600, renderPopup, fitKey }: {
  points: MapPoint[]; selected?: string | null; onSelect?: (id: string | null) => void; height?: number | string;
  renderPopup?: (id: string) => ReactNode; fitKey?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const L = useRef<typeof Leaflet | null>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const group = useRef<any>(null);
  const markers = useRef(new Map<string, { m: Leaflet.Marker; p: MapPoint }>());
  const popup = useRef<Leaflet.Popup | null>(null);
  const fitted = useRef<string | null>(null);
  const onSelectRef = useRef(onSelect);
  const [ready, setReady] = useState(false);
  const [popupEl, setPopupEl] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // Создаём карту один раз.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const lf = await import("leaflet");
      const { MarkerClusterGroup } = await import("leaflet.markercluster");
      if (cancelled || !box.current) return;
      const Lx = ((lf as any).default || lf) as typeof Leaflet;
      L.current = Lx;
      const m = Lx.map(box.current, { center: BISHKEK, zoom: 12, zoomControl: false, attributionControl: true });
      Lx.control.zoom({ position: "topright", zoomInTitle: "Приблизить", zoomOutTitle: "Отдалить" }).addTo(m);
      m.attributionControl.setPrefix(false);
      Lx.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© участники OpenStreetMap" }).addTo(m);
      const g = new MarkerClusterGroup({
        showCoverageOnHover: false, maxClusterRadius: 48, spiderfyOnMaxZoom: true,
        iconCreateFunction: (c: any) => {
          const n = c.getChildCount();
          const s = Math.round(Math.min(60, 34 + Math.log2(n) * 6));
          return Lx.divIcon({ html: `<div class="kp-cluster" style="width:${s}px;height:${s}px">${n}</div>`, className: "", iconSize: Lx.point(s, s) });
        },
      } as any);
      m.addLayer(g as any);
      m.on("click", () => onSelectRef.current?.(null));
      map.current = m;
      group.current = g;
      setReady(true);
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  const icon = (p: MapPoint, on: boolean) =>
    L.current!.divIcon({
      className: "", iconSize: [0, 0], iconAnchor: [0, 0],
      html: `<div class="kp-pin${on ? " kp-pin-on" : ""}" style="${on ? "" : `background:${p.color || "#ff5900"}`}">${esc(p.label)}</div>`,
    });

  // Маркеры: пересоздаём при смене набора точек.
  useEffect(() => {
    if (!ready || !L.current || !map.current) return;
    const Lx = L.current;
    group.current.clearLayers();
    markers.current.clear();
    const list = points.map((p) => {
      const m = Lx.marker([p.lat, p.lng], { icon: icon(p, p.id === selected), riseOnHover: true });
      m.on("click", (e) => {
        Lx.DomEvent.stopPropagation(e as any);
        onSelectRef.current?.(p.id);
      });
      markers.current.set(p.id, { m, p });
      return m;
    });
    group.current.addLayers(list);
    const key = fitKey ?? "init";
    if (fitted.current !== key && points.length) {
      fitted.current = key;
      if (points.length === 1) map.current.setView([points[0].lat, points[0].lng], 15);
      else map.current.fitBounds(Lx.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number])), { padding: [40, 40], maxZoom: 15 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, points, fitKey]);

  // Выбранный объект: подсвечиваем маркер, раскрываем кластер и показываем карточку.
  const prevSel = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || !L.current || !map.current) return;
    const prev = prevSel.current ? markers.current.get(prevSel.current) : null;
    if (prev) {
      prev.m.setIcon(icon(prev.p, false));
      prev.m.setZIndexOffset(0);
    }
    prevSel.current = selected || null;
    const old = popup.current;
    popup.current = null;
    old?.remove();
    setPopupEl(null);
    const cur = selected ? markers.current.get(selected) : null;
    if (!cur) return;
    cur.m.setIcon(icon(cur.p, true));
    cur.m.setZIndexOffset(1000);
    if (!renderPopup) return;
    group.current.zoomToShowLayer(cur.m, () => {
      if (prevSel.current !== cur.p.id) return;
      const el = document.createElement("div");
      const pp = L.current!.popup({ className: "kp-popup", closeButton: true, autoPanPadding: [20, 20], offset: [0, -26], maxWidth: 300, minWidth: 280 })
        .setLatLng(cur.m.getLatLng()).setContent(el).openOn(map.current!);
      pp.on("remove", () => {
        if (popup.current === pp) {
          popup.current = null;
          setPopupEl(null);
          onSelectRef.current?.(null);
        }
      });
      popup.current = pp;
      setPopupEl(el);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, selected, points]);

  // Карточку рисует React уже после открытия попапа — пересчитываем размер и сдвигаем карту, чтобы она влезла целиком.
  useEffect(() => {
    if (!popupEl) return;
    const id = requestAnimationFrame(() => {
      const pp = popup.current as any;
      pp?.update();
      pp?._adjustPan?.();
    });
    return () => cancelAnimationFrame(id);
  }, [popupEl]);

  // Пересчёт размеров, если контейнер изменился.
  useEffect(() => {
    if (!ready || !box.current) return;
    const ro = new ResizeObserver(() => map.current?.invalidateSize());
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [ready]);

  return (
    <>
      <div ref={box} className="kp-map overflow-hidden rounded-card border border-mist bg-[#f2efe9]" style={{ height }} />
      {popupEl && selected && renderPopup ? createPortal(renderPopup(selected), popupEl) : null}
    </>
  );
}
