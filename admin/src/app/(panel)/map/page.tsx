"use client";
import Link from "next/link";
import { useMemo, useState } from "react";

import { Icon } from "@/components/Icons";
import { fullPrice, params, shortPrice } from "@/components/ListingBits";
import { TileMap } from "@/components/TileMap";
import { Card, ErrorBox, PageHeader, Spinner } from "@/components/ui";
import { useApi } from "@/lib/hooks";

const DEAL_COLOR: Record<string, string> = { SALE: "#e98936", RENT: "#5b7fa6" };

/** Карта всех опубликованных объектов: кластеры, фильтры, карточка по клику. */
export default function MapPage() {
  const q = useApi<any>("/map/listings/");
  const [deal, setDeal] = useState("");
  const [cat, setCat] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const all: any[] = useMemo(() => q.data?.items || [], [q.data]);
  const cats = useMemo(() => {
    const m = new Map<string, { name: string; n: number }>();
    all.forEach((x) => m.set(x.category, { name: x.category_name, n: (m.get(x.category)?.n || 0) + 1 }));
    return Array.from(m.entries()).sort((a, b) => b[1].n - a[1].n);
  }, [all]);
  const items = useMemo(() => all.filter((x) => (!deal || x.deal_type === deal) && (!cat || x.category === cat)
    && (!search || `${x.title} ${x.address} ${x.district}`.toLowerCase().includes(search.toLowerCase()))), [all, deal, cat, search]);
  const points = useMemo(() => items.map((x) => ({ id: x.id, lat: x.lat, lng: x.lng, label: shortPrice(x.price_usd), color: DEAL_COLOR[x.deal_type] })), [items]);
  const byId = useMemo(() => new Map(all.map((x) => [x.id, x])), [all]);

  if (q.loading && !q.data) return <Spinner />;
  if (!q.data) return <ErrorBox error={q.error} />;

  const chip = (on: boolean) => `inline-flex h-8 items-center rounded-full border px-3.5 text-[13px] font-medium transition-[background-color,border-color,color] duration-150 ${on ? "border-ember/40 bg-ember-tint text-ember-ink" : "border-line-soft bg-paper text-graphite hover:border-line hover:text-ink"}`;

  return (
    <div>
      <PageHeader title="Карта объектов" subtitle={`На карте ${items.length} из ${q.data.published_total} опубликованных${q.data.without_coords ? ` · без координат: ${q.data.without_coords}` : ""}`} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button className={chip(!deal)} onClick={() => setDeal("")}>Все</button>
        <button className={chip(deal === "SALE")} onClick={() => setDeal("SALE")}><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: DEAL_COLOR.SALE }} />Продажа</button>
        <button className={chip(deal === "RENT")} onClick={() => setDeal("RENT")}><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: DEAL_COLOR.RENT }} />Аренда</button>
        <span className="mx-1.5 h-5 w-px bg-line" />
        <button className={chip(!cat)} onClick={() => setCat("")}>Все типы</button>
        {cats.map(([code, c]) => <button key={code} className={chip(cat === code)} onClick={() => setCat(code)}>{c.name} <span className="opacity-60">{c.n}</span></button>)}
      </div>

      <div className="grid grid-cols-[1fr_340px] gap-4">
        <TileMap height="calc(100vh - 250px)" fitKey={`${deal}|${cat}|${search}`} selected={sel} onSelect={setSel}
          points={points}
          renderPopup={(id) => {
            const x = byId.get(id);
            if (!x) return null;
            return (
              <Card className="animate-pop overflow-hidden p-0 shadow-pop">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {x.cover ? <img src={x.cover} alt="" className="h-36 w-full object-cover" /> : <div className="flex h-24 items-center justify-center bg-fog text-mist"><Icon name="home" size={26} /></div>}
                <div className="p-3">
                  <div className="text-[17px] font-semibold">{fullPrice(x.price, x.currency)}</div>
                  <div className="truncate text-sm font-medium">{x.title}</div>
                  <div className="text-xs text-graphite">{[x.category_name, x.deal_type_name, params(x)].filter(Boolean).join(" · ")}</div>
                  <div className="truncate text-xs text-pewter">{[x.district, x.address].filter(Boolean).join(", ")}</div>
                  <Link href={`/listings/${x.id}`} className="mt-3 block rounded-[10px] bg-ember py-2 text-center text-sm font-medium text-white transition-colors hover:bg-ember-pressed">Открыть объект</Link>
                </div>
              </Card>
            );
          }} />

        <Card className="flex flex-col p-0" >
          <div className="border-b border-hairline p-3">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Найти по адресу или названию" className="field w-full px-3" />
          </div>
          <div className="flex-1 overflow-y-auto p-2" style={{ maxHeight: "calc(100vh - 315px)" }}>
            {items.length ? items.map((x) => (
              <button key={x.id} onClick={() => setSel(x.id)} className={`flex w-full gap-3 rounded-xl p-2 text-left transition-colors ${sel === x.id ? "bg-ember-tint" : "hover:bg-fog"}`}>
                <div className="h-14 w-16 shrink-0 overflow-hidden rounded-lg bg-fog">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {x.cover ? <img src={x.cover} alt="" className="h-full w-full object-cover" /> : null}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold">{fullPrice(x.price, x.currency)}</div>
                  <div className="truncate text-sm">{x.title}</div>
                  <div className="truncate text-xs text-graphite">{[x.district, params(x)].filter(Boolean).join(" · ")}</div>
                </div>
              </button>
            )) : <p className="p-6 text-center text-sm text-graphite">Ничего не найдено</p>}
          </div>
        </Card>
      </div>
    </div>
  );
}
