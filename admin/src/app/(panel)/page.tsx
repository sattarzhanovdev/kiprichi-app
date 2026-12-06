"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";

import { Icon } from "@/components/Icons";
import { ListingMini, shortPrice } from "@/components/ListingBits";
import { TileMap } from "@/components/TileMap";
import { Badge, Card, ErrorBox, PageHeader, Spinner, Status, STATUS_LABEL } from "@/components/ui";
import { fmtDate, money, useApi } from "@/lib/hooks";
import { ACTIONS, ENTITIES, ru, STAGE } from "@/lib/ru";

/** A-01: дашборд администратора — очереди, деньги, бонусы, динамика за 14 дней. */
export default function Dashboard() {
  const { data: d, error, loading } = useApi<any>("/dashboard/");
  if (loading && !d) return <Spinner />;
  if (!d) return <ErrorBox error={error} />;
  const queues: [string, number, string, string, string][] = [
    ["Объявления на модерации", d.queue_listings, "/moderation", "shield", "#ff5900"],
    ["Reels на модерации", d.queue_reels, "/moderation?tab=reels", "play", "#8b5cf6"],
    ["Заявки на роли", d.queue_roles, "/roles", "badge", "#4f8cf7"],
    ["Жалобы", d.queue_complaints, "/complaints", "flag", "#d92d20"],
    ["Задания на проверке", d.queue_quests, "/quest-reviews", "check", "#12b76a"],
  ];
  const kpi: [string, string, string, string, string][] = [
    ["Пользователи", d.users_total.toLocaleString("ru"), `+${d.users_new_24h} за сутки`, "users", "#4f8cf7"],
    ["Опубликовано объявлений", String(d.listings_published), "сейчас в каталоге", "building", "#ff5900"],
    ["Выручка за 30 дней", money(d.revenue_30d), `${d.orders_30d} оплат · ${money(d.revenue_24h)} за сутки`, "wallet", "#12b76a"],
    ["Активные подписки", String(d.active_subscriptions), "платные тарифы", "layers", "#8b5cf6"],
    ["Кирпичей за 30 дней", d.bonus_issued_30d.toLocaleString("ru"), `потрачено ${d.bonus_spent_30d.toLocaleString("ru")}`, "bricks", "#f5a524"],
  ];
  return (
    <div>
      <PageHeader title="Рабочий стол" subtitle={`Сегодня ${new Date().toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" })} · состояние платформы и задачи`} />
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-pewter">Задачи на сейчас</div>
      <div className="grid grid-cols-5 gap-3">
        {queues.map(([label, n, href, icon, color]) => (
          <Link key={label} href={href} className={`group flex items-center gap-3 rounded-xl border bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition hover:shadow-md ${n ? "border-[#ffd4bf]" : "border-[#e3e6ec]"}`}>
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ background: `${color}18`, color }}><Icon name={icon} size={21} /></div>
            <div className="min-w-0 flex-1">
              <div className="tabular text-2xl font-semibold leading-7">{n}</div>
              <div className="text-[12px] leading-tight text-graphite">{label}</div>
            </div>
            {n ? <span className="h-2 w-2 shrink-0 rounded-full bg-ember" /> : null}
          </Link>
        ))}
      </div>
      <div className="mb-2 mt-5 text-[11px] font-semibold uppercase tracking-wider text-pewter">Показатели</div>
      <div className="grid grid-cols-5 gap-3">
        {kpi.map(([label, v, sub, icon, color]) => (
          <Card key={label} className="p-4">
            <div className="flex items-center justify-between">
              <div className="text-[12.5px] font-medium text-graphite">{label}</div>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: `${color}18`, color }}><Icon name={icon} size={17} /></div>
            </div>
            <div className="tabular mt-1 text-[26px] font-semibold leading-8">{v}</div>
            <div className="mt-1 text-xs text-pewter">{sub}</div>
          </Card>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-3">
        <Chart title="Новые пользователи" data={d.series} k="users" />
        <Chart title="Отправлено на модерацию" data={d.series} k="listings" />
        <Chart title="Выручка, сом" data={d.series} k="revenue" />
      </div>
      <Overview />
    </div>
  );
}

function Block({ title, href, link, children, className = "" }: { title: string; href?: string; link?: string; children: React.ReactNode; className?: string }) {
  return (
    <Card className={className}>
      <div className="mb-3 flex items-baseline justify-between">
        <div className="font-semibold">{title}</div>
        {href ? <Link href={href} className="text-sm text-ember hover:underline">{link || "Все"} →</Link> : null}
      </div>
      {children}
    </Card>
  );
}

function Bars({ rows, color = "bg-ink/85" }: { rows: { name: string; n: number }[]; color?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  if (!rows.length) return <p className="text-sm text-steel">Нет данных</p>;
  return (
    <div className="space-y-2.5">
      {rows.map((r) => (
        <div key={r.name}>
          <div className="mb-1 flex justify-between text-sm"><span>{r.name}</span><span className="tabular font-semibold">{r.n}</span></div>
          <div className="h-2 rounded-full bg-fog"><div className={`h-2 rounded-full ${color}`} style={{ width: `${(r.n / max) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  );
}

const DEAL_COLOR: Record<string, string> = { SALE: "#ff5900", RENT: "#2f6fdb" };

/** Нижняя часть дашборда: карта, разрезы объявлений, лидеры и последние события. */
function Overview() {
  const router = useRouter();
  const { data: o } = useApi<any>("/overview/");
  const map = useApi<any>("/map/listings/");
  const points = useMemo(() => (map.data?.items || []).map((x: any) => ({ id: x.id, lat: x.lat, lng: x.lng, label: shortPrice(x.price_usd), color: DEAL_COLOR[x.deal_type] })), [map.data]);
  if (!o) return <div className="mt-6"><Spinner /></div>;
  const statusRows = Object.entries(o.by_status as Record<string, number>).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ name: STATUS_LABEL[k] || k, n }));
  const stageRows = ["NEW", "FIRST_CONTACT", "VIEWING", "NEGOTIATION", "WON", "LOST"].map((k) => ({ name: STAGE[k][0], n: o.leads_by_stage[k] || 0 }));
  const totals: [string, any, string][] = [
    ["Всего объявлений", o.totals.listings, "/listings"], ["Reels опубликовано", o.totals.reels, "/reels"], ["Лидов в CRM", o.totals.leads, "/leads"],
    ["Организаций", o.totals.organizations, "/organizations"], ["Средняя цена", shortPrice(o.totals.avg_price_usd), "/listings"], ["Просмотров объявлений", o.totals.views.toLocaleString("ru"), "/listings"],
  ];
  return (
    <div className="mt-3 space-y-3">
      <div className="grid grid-cols-6 gap-3">
        {totals.map(([l, v, href]) => (
          <Link key={l} href={href} className="rounded-xl border border-[#e3e6ec] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:border-ember">
            <div className="text-sm text-graphite">{l}</div><div className="tabular mt-1 text-2xl font-semibold">{v}</div>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Block title="Опубликованные объекты на карте" href="/map" link="Открыть карту" className="col-span-2">
          {map.data ? (
            <TileMap height={380} points={points}
              onSelect={(id) => { if (id) router.push(`/listings/${id}`); }} />
          ) : <Spinner />}
        </Block>
        <Block title="Объявления по статусам" href="/listings">
          <Bars rows={statusRows} />
          <div className="mt-5 flex gap-2">
            {Object.entries(o.by_deal as Record<string, number>).map(([k, n]) => <Badge key={k}>{k}: {n}</Badge>)}
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-card bg-fog p-2"><div className="tabular text-lg font-semibold">{o.week.listings}</div><div className="text-[11px] text-graphite">объявл. за неделю</div></div>
            <div className="rounded-card bg-fog p-2"><div className="tabular text-lg font-semibold">{o.week.users}</div><div className="text-[11px] text-graphite">польз. за неделю</div></div>
            <div className="rounded-card bg-fog p-2"><div className="tabular text-lg font-semibold">{o.week.leads}</div><div className="text-[11px] text-graphite">лидов за неделю</div></div>
          </div>
        </Block>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Block title="Опубликовано по категориям"><Bars rows={o.by_category} color="bg-ember" /></Block>
        <Block title="Популярные районы"><Bars rows={o.by_district} /></Block>
        <Block title="Воронка лидов" href="/leads"><Bars rows={stageRows} color="bg-success" /></Block>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Block title="Самые просматриваемые" href="/listings">
          {o.top_listings.length ? o.top_listings.map((l: any) => (
            <div key={l.id} className="flex items-center"><div className="min-w-0 flex-1"><ListingMini l={l} compact /></div><span className="tabular shrink-0 text-sm text-graphite">👁 {l.views}</span></div>
          )) : <p className="text-sm text-steel">Нет данных</p>}
        </Block>
        <Block title="Новые объявления" href="/listings">
          {o.recent_listings.map((l: any) => <ListingMini key={l.id} l={l} compact />)}
        </Block>
        <Block title="Лучшие агентства" href="/organizations">
          {o.top_orgs.length ? o.top_orgs.map((g: any, i: number) => (
            <Link key={g.id} href={`/organizations/${g.id}`} className="flex items-center gap-3 rounded-card p-2 hover:bg-fog">
              <span className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${i === 0 ? "bg-ember text-white" : "bg-fog"}`}>{i + 1}</span>
              <span className="flex-1 font-medium">{g.name}</span><span className="tabular text-sm text-graphite">{g.n} объявл.</span>
            </Link>
          )) : <p className="text-sm text-steel">Пока нет агентств с объявлениями</p>}
        </Block>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Block title="Новые пользователи" href="/users">
          {o.recent_users.map((u: any) => (
            <Link key={u.id} href={`/users/${u.id}`} className="flex items-center gap-3 rounded-card p-2 hover:bg-fog">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-ember-tint font-semibold text-ember">{u.name[0]}</div>
              <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{u.name}</div><div className="text-xs text-pewter">{u.phone}</div></div>
              <span className="text-xs text-graphite">{fmtDate(u.at, false)}</span>
            </Link>
          ))}
        </Block>
        <Block title="Последние заказы" href="/finance">
          {o.recent_orders.length ? o.recent_orders.map((x: any) => (
            <div key={x.id} className="flex items-center gap-3 border-b border-fog py-2 last:border-0">
              <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{x.title}</div><div className="text-xs text-pewter">{x.who} · {fmtDate(x.at)}</div></div>
              <div className="text-right"><div className="tabular text-sm font-semibold">{money(x.amount)}</div><Status s={x.status} /></div>
            </div>
          )) : <p className="text-sm text-steel">Заказов пока нет</p>}
        </Block>
        <Block title="Последние действия" href="/audit">
          {o.recent_audit.map((e: any, i: number) => (
            <div key={i} className="flex gap-3 py-1.5 text-sm">
              <div className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-mist" />
              <div className="min-w-0"><div><b>{e.actor}</b> — {ru(ACTIONS, e.action).toLowerCase()}</div><div className="text-xs text-pewter">{ru(ENTITIES, e.entity_type)} · {fmtDate(e.at)}</div></div>
            </div>
          ))}
        </Block>
      </div>
    </div>
  );
}

function Chart({ title, data, k }: { title: string; data: any[]; k: string }) {
  const max = Math.max(1, ...data.map((x) => x[k]));
  const total = data.reduce((s, x) => s + x[k], 0);
  return (
    <Card>
      <div className="flex items-baseline justify-between">
        <div className="text-sm text-graphite">{title}</div>
        <div className="tabular text-sm font-semibold">{Math.round(total).toLocaleString("ru")}</div>
      </div>
      <div className="mt-4 flex h-32 items-end gap-1">
        {data.map((x) => (
          <div key={x.date} className="group relative flex-1">
            <div className="w-full rounded-t bg-ink/85 group-hover:bg-ember" style={{ height: `${Math.max(2, (x[k] / max) * 120)}px` }} />
            <div className="pointer-events-none absolute -top-7 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded bg-carbon px-1.5 py-0.5 text-[11px] text-paper group-hover:block">
              {new Date(x.date).getDate()}: {Math.round(x[k]).toLocaleString("ru")}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-steel">
        <span>{new Date(data[0]?.date).toLocaleDateString("ru", { day: "numeric", month: "short" })}</span>
        <span>{new Date(data[data.length - 1]?.date).toLocaleDateString("ru", { day: "numeric", month: "short" })}</span>
      </div>
    </Card>
  );
}
