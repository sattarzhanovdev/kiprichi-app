"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ReactNode, useState } from "react";

import { Icon, IconName } from "./Icons";
import { fullPrice } from "./ListingBits";
import { STATUS_LABEL, STATUS_TONE } from "./ui";

/** Блоки страниц «Подробнее» — те же приёмы, что на экранах специалиста и объекта в мобильном приложении. */

export const fmtDay = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" }).replace(" г.", "") : "—";
export const num = (v: number | string) => Math.round(Number(v || 0)).toLocaleString("ru-RU");

export function BackButton({ glass }: { glass?: boolean }) {
  const router = useRouter();
  return (
    <button onClick={() => router.back()} aria-label="Назад"
      className={`flex h-10 w-10 items-center justify-center rounded-full text-ink transition-transform duration-150 active:scale-95 ${glass ? "bg-paper/80 backdrop-blur-md hover:bg-paper" : "bg-paper hover:bg-track"}`}>
      <Icon name="chevronLeft" size={20} />
    </button>
  );
}

export function Avatar({ photo, name, size = 44, radius = 14 }: { photo?: string | null; name: string; size?: number; radius?: number }) {
  const initials = name.replace(/[«»"'()]/g, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <div className="flex shrink-0 items-center justify-center overflow-hidden bg-ember-tint font-display font-medium text-ember-ink"
      style={{ width: size, height: size, borderRadius: radius, fontSize: size * 0.36 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : initials || "?"}
    </div>
  );
}

/** Обложка со скруглением снизу, квадратный аватар внахлёст, имя и действия. */
export function Hero({ cover, photo, name, lines, tags, actions }: {
  cover?: string | null; photo?: string | null; name: string; lines: ReactNode[]; tags?: ReactNode; actions?: ReactNode;
}) {
  return (
    <header>
      <div className={`relative overflow-hidden rounded-[28px] bg-track ${cover ? "h-56" : "h-28"}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {cover ? <img src={cover} alt="" className="h-full w-full object-cover" /> : null}
        <div className="absolute left-5 top-5"><BackButton glass /></div>
      </div>
      <div className="flex flex-wrap items-start gap-x-5 gap-y-4 px-7">
        <div className="relative -mt-9 rounded-[24px] bg-canvas p-1"><Avatar photo={photo} name={name} size={104} radius={20} /></div>
        <div className="min-w-0 flex-1 basis-72 pt-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="font-display text-[30px] font-medium leading-9 tracking-[-0.01em]">{name}</h1>
            {tags}
          </div>
          <div className="mt-1.5 space-y-0.5 text-[15px] text-pewter">{lines.filter(Boolean).map((l, i) => <div key={i}>{l}</div>)}</div>
        </div>
        {actions ? <div className="flex items-center gap-2 pt-5">{actions}</div> : null}
      </div>
    </header>
  );
}

export function Tag({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "blue" | "ember" | "success" | "danger" | "warning" }) {
  const c = {
    neutral: "bg-track text-graphite", blue: "bg-[#dce8fc] text-[#2459c4]", ember: "bg-ember-tint text-ember-ink",
    success: "bg-success-tint text-success", danger: "bg-danger-tint text-danger", warning: "bg-warning-tint text-warning",
  }[tone];
  return <span className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm font-medium ${c}`}>{children}</span>;
}

/** Плитка показателя: крупное значение и подпись под ним. */
export function Stat({ value, label, accent }: { value: ReactNode; label: string; accent?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-[18px] bg-paper px-5 py-4">
      <div className="tabular flex items-center gap-2 truncate font-display text-[26px] font-medium leading-8">{accent}{value}</div>
      <div className="mt-0.5 truncate text-sm text-pewter">{label}</div>
    </div>
  );
}

export function Section({ title, count, extra, children }: { title: string; count?: number; extra?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-3.5 flex min-h-9 flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-[21px] font-medium leading-7 tracking-normal">{title}{count ? <span className="tabular ml-2 text-steel">{count}</span> : null}</h2>
        {extra}
      </div>
      {children}
    </section>
  );
}

/** Фильтр-пилюли, как «Все публикации / Продажа / Аренда» в профиле специалиста. */
export function Pills<K extends string>({ value, items, onChange }: { value: K; items: { key: K; label: string }[]; onChange: (k: K) => void }) {
  return (
    <div className="flex flex-wrap gap-1">
      {items.map((it) => (
        <button key={it.key} onClick={() => onChange(it.key)} aria-pressed={value === it.key}
          className={`h-9 rounded-full px-4 text-sm font-medium transition-colors ${value === it.key ? "bg-ember-soft text-ember-ink" : "text-pewter hover:bg-track hover:text-ink"}`}>{it.label}</button>
      ))}
    </div>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="rounded-[18px] bg-paper px-5 py-5 text-sm text-pewter">{children}</p>;
}

/** Сгруппированный список: белая плашка, строки с тонкими разделителями. */
export function Group({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-hairline overflow-hidden rounded-[18px] bg-paper">{children}</div>;
}

export function Row({ icon, lead, title, subtitle, value, href }: {
  icon?: IconName; lead?: ReactNode; title: ReactNode; subtitle?: ReactNode; value?: ReactNode; href?: string;
}) {
  const body = (
    <>
      {lead}
      {icon ? <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ember-tint text-ember-ink"><Icon name={icon} size={17} /></span> : null}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-medium">{title}</div>
        {subtitle ? <div className="truncate text-[13px] text-pewter">{subtitle}</div> : null}
      </div>
      {value !== undefined ? <div className="shrink-0 text-right text-[15px]">{value}</div> : null}
      {href ? <Icon name="chevronRight" size={16} className="shrink-0 text-mist" /> : null}
    </>
  );
  const cls = "flex min-h-[60px] items-center gap-3 px-4 py-2.5";
  if (!href) return <div className={cls}>{body}</div>;
  return /^(tel|mailto|https?):/.test(href)
    ? <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className={`${cls} transition-colors hover:bg-[#faf8f5]`}>{body}</a>
    : <Link href={href} className={`${cls} transition-colors hover:bg-[#faf8f5]`}>{body}</Link>;
}

/** Строка «название — значение», как в «Общей информации» объекта. */
export function Fact({ label, value }: { label: string; value: ReactNode }) {
  return <div className="flex justify-between gap-4 px-4 py-3 text-[15px]"><span className="text-pewter">{label}</span><span className="min-w-0 break-words text-right">{value || "—"}</span></div>;
}

/** Первые строки списка и кнопка «Показать все». */
export function Expandable<T>({ items, limit, render, wrap }: { items: T[]; limit: number; render: (x: T, i: number) => ReactNode; wrap: (children: ReactNode) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {wrap(items.slice(0, open ? undefined : limit).map(render))}
      {items.length > limit ? (
        <button onClick={() => setOpen(!open)} className="mt-3 h-9 rounded-full bg-track px-4 text-sm font-medium text-graphite transition-colors hover:bg-line-soft hover:text-ink">
          {open ? "Свернуть" : `Показать ещё ${items.length - limit}`}
        </button>
      ) : null}
    </>
  );
}

const DOT: Record<string, string> = { success: "bg-[#6fd19f]", warning: "bg-[#ffc46b]", danger: "bg-[#ff8a7e]", ember: "bg-ember" };

export function PhotoChip({ children, status }: { children: ReactNode; status?: string }) {
  return (
    <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-carbon/60 px-3 text-[13px] font-medium text-paper backdrop-blur-sm">
      {status ? <span className={`h-1.5 w-1.5 rounded-full ${DOT[STATUS_TONE[status]] || "bg-mist"}`} /> : null}{children}
    </span>
  );
}

/** Публикация, как в приложении: листаемые фото с плашками и точками, под ними адрес, цена и параметры. */
export function ListingCard({ l }: { l: any }) {
  // prev и dir нужны для анимации: какое фото уходит и в какую сторону листают.
  const [{ i, prev, dir }, setPos] = useState({ i: 0, prev: -1, dir: 1 });
  const photos: string[] = l.photos || [];
  const step = (d: number) => setPos((p) => ({ i: (p.i + d + photos.length) % photos.length, prev: p.i, dir: d }));
  const motion = (k: number) => {
    if (k === i) return prev < 0 ? "" : dir > 0 ? "animate-in-right" : "animate-in-left";
    if (k === prev) return `${dir > 0 ? "animate-out-left" : "animate-out-right"} motion-reduce:invisible`;
    return "invisible";
  };
  const facts = [l.rooms ? `${l.rooms}-комн.` : null, l.area ? `${Number(l.area).toLocaleString("ru-RU")} м²` : null, l.floor ? `${l.floor} этаж` : null].filter(Boolean);
  return (
    <article className="group relative min-w-0">
      <div className="relative aspect-[1.55] overflow-hidden rounded-[18px] bg-track">
        {photos.length ? (
          // Все фото карточки загружаются сразу, поэтому листание не ждёт сеть.
          <div className="absolute inset-0 transition-transform duration-500 ease-[var(--ease-apple)] group-hover:scale-[1.02]">
            {photos.map((src, k) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={k} src={src} alt="" loading="eager" fetchPriority={k ? "low" : "auto"} className={`absolute inset-0 h-full w-full object-cover motion-reduce:animate-none ${motion(k)}`} />
            ))}
          </div>
        ) : <div className="flex h-full items-center justify-center text-mist"><Icon name="home" size={30} /></div>}
        <div className="absolute inset-x-3 top-3 flex flex-wrap gap-1.5">
          <PhotoChip status={l.status}>{STATUS_LABEL[l.status] || l.status}</PhotoChip>
          <PhotoChip>{l.deal_type}</PhotoChip>
        </div>
        {photos.length > 1 ? (
          <div className="absolute bottom-3.5 left-4 flex gap-1">{photos.map((_, k) => <span key={k} className={`h-1.5 w-1.5 rounded-full ${k === i ? "bg-ember" : "bg-paper/90"}`} />)}</div>
        ) : null}
      </div>
      <div className="mt-3 px-1">
        <div className="flex items-center gap-1.5 text-sm text-pewter">
          <Icon name="pin" size={15} className="shrink-0" />
          <span className="truncate">{[l.address, l.district ? `${l.district} р-н` : null].filter(Boolean).join(", ") || l.category}</span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
          <span className="tabular font-display text-lg font-semibold">{fullPrice(l.price, l.currency)}</span>
          {facts.length ? <span className="text-[15px] text-graphite">{facts.join(" · ")}</span> : null}
        </div>
        <div className="mt-0.5 flex items-center gap-3 text-[13px] text-pewter">
          <span className="min-w-0 truncate">{l.title}</span>
          <span className="tabular ml-auto flex shrink-0 items-center gap-1"><Icon name="eye" size={14} />{num(l.views)}</span>
          <span className="tabular flex shrink-0 items-center gap-1"><Icon name="heart" size={13} />{num(l.favorites)}</span>
        </div>
      </div>
      <Link href={`/listings/${l.id}`} aria-label={l.title} className="absolute inset-0 rounded-[18px]" />
      {photos.length > 1 ? (
        <div className="pointer-events-none absolute inset-x-3 top-0 flex aspect-[1.55] items-center justify-between opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
          <button onClick={() => step(-1)} aria-label="Предыдущее фото" className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full bg-paper/85 backdrop-blur-md hover:bg-paper"><Icon name="chevronLeft" size={17} /></button>
          <button onClick={() => step(1)} aria-label="Следующее фото" className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full bg-paper/85 backdrop-blur-md hover:bg-paper"><Icon name="chevronRight" size={17} /></button>
        </div>
      ) : null}
    </article>
  );
}

type Filter = "all" | "PUBLISHED" | "other";

/** Публикации пользователя или организации с фильтром. */
export function Listings({ items, total, allHref }: { items: any[]; total: number; allHref?: string }) {
  const [f, setF] = useState<Filter>("all");
  const shown = items.filter((l) => f === "all" || (l.status === "PUBLISHED") === (f === "PUBLISHED"));
  return (
    <Section title="Публикации" count={total} extra={items.length ? (
      <Pills value={f} onChange={setF} items={[{ key: "all", label: "Все" }, { key: "PUBLISHED", label: "Опубликованы" }, { key: "other", label: "Не на витрине" }]} />
    ) : null}>
      {shown.length ? (
        <Expandable key={f} items={shown} limit={6} render={(l: any) => <ListingCard key={l.id} l={l} />}
          wrap={(c) => <div className="grid gap-x-5 gap-y-8 sm:grid-cols-2">{c}</div>} />
      ) : <Note>Здесь пока нет объектов</Note>}
      {allHref && total > items.length ? <Link href={allHref} className="mt-3 block text-sm font-medium text-ember-ink">Показаны последние {items.length} из {total}</Link> : null}
    </Section>
  );
}

/** Видеообзоры: вертикальные обложки с подписью. */
export function Reels({ items, title = "Видеообзоры" }: { items: any[]; title?: string }) {
  if (!items.length) return null;
  return (
    <Section title={title} count={items.length}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4">
        {items.map((r) => (
          <a key={r.id} href={r.url} target="_blank" rel="noreferrer" className="relative block aspect-[3/4] overflow-hidden rounded-[18px] bg-carbon">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {r.poster ? <img src={r.poster} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/5 to-black/10" />
            <div className="absolute left-3 top-3"><PhotoChip status={r.status}>{STATUS_LABEL[r.status] || r.status}</PhotoChip></div>
            <div className="absolute inset-x-3.5 bottom-3 text-paper">
              <div className="line-clamp-2 text-sm font-medium leading-[18px]">{r.caption || r.listing?.title || "Обзор объекта"}</div>
              <div className="tabular mt-1.5 flex items-center gap-1.5 text-[13px] text-paper/85"><Icon name="eye" size={14} />{num(r.views)}</div>
            </div>
          </a>
        ))}
      </div>
    </Section>
  );
}
