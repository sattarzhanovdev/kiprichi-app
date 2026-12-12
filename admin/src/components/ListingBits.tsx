"use client";
import Link from "next/link";

import { Icon } from "./Icons";
import { Status } from "./ui";

export const shortPrice = (usd: any) => {
  const n = Number(usd || 0);
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1).replace(".", ",")} млн`;
  if (n >= 1000) return `$${Math.round(n / 1000)} тыс`;
  return `$${Math.round(n)}`;
};
export const fullPrice = (price: any, cur: string) => `${Math.round(Number(price || 0)).toLocaleString("ru-RU")} ${cur === "USD" ? "$" : cur === "KGS" ? "сом" : cur}`;

export const params = (l: any) => [l.rooms ? `${l.rooms}-комн.` : null, l.area ? `${Number(l.area).toLocaleString("ru-RU")} м²` : null].filter(Boolean).join(" · ");

/** Мини-карточка объявления: фото, цена, заголовок, район. */
export function ListingMini({ l, compact }: { l: any; compact?: boolean }) {
  return (
    <Link href={`/listings/${l.id}`} className="group flex gap-3 rounded-xl p-2 transition-colors hover:bg-fog">
      <div className={`${compact ? "h-14 w-14" : "h-16 w-20"} shrink-0 overflow-hidden rounded-[10px] bg-fog`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {l.cover ? <img src={l.cover} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-mist"><Icon name="home" size={18} /></div>}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold group-hover:text-ember-ink">{l.title}</div>
        <div className="truncate text-xs text-graphite">{[l.category, l.district, params(l)].filter(Boolean).join(" · ")}</div>
        <div className="mt-0.5 flex items-center gap-2 text-sm font-semibold">{fullPrice(l.price, l.currency)}{l.status && l.status !== "PUBLISHED" ? <Status s={l.status} /> : null}</div>
      </div>
    </Link>
  );
}
