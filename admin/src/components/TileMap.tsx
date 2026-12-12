"use client";
/** Карта админки: Яндекс Карты; если JS API Яндекса не загрузился — запасная карта на Leaflet/OpenStreetMap. */
import { ReactNode, useEffect, useState } from "react";

import { api } from "@/lib/api";

import { LeafletMap } from "./LeafletMap";
import { loadYandex, YandexMap } from "./YandexMap";

export type MapPoint = { id: string; lat: number; lng: number; label: string; color?: string };

type Props = {
  points: MapPoint[]; selected?: string | null; onSelect?: (id: string | null) => void; height?: number | string;
  renderPopup?: (id: string) => ReactNode; fitKey?: string;
};

let engine: Promise<{ ymaps: unknown } | null> | null = null;
function pickEngine() {
  engine ??= api<{ yandex_key: string }>("/maps/config/")
    .catch(() => ({ yandex_key: "" }))
    .then((c) => loadYandex(c.yandex_key || ""))
    .then((ymaps) => ({ ymaps }))
    .catch(() => null);
  return engine;
}

export function TileMap(props: Props) {
  const [state, setState] = useState<{ ymaps: unknown } | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    pickEngine().then((e) => alive && setState(e));
    return () => {
      alive = false;
    };
  }, []);
  if (state === undefined) {
    return <div className="animate-pulse rounded-card border border-line-soft bg-fog" style={{ height: props.height ?? 600 }} />;
  }
  return state ? <YandexMap ymaps={state.ymaps} {...props} /> : <LeafletMap {...props} />;
}
