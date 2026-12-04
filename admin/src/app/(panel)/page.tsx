"use client";
import Link from "next/link";

import { Card, ErrorBox, PageHeader, Spinner } from "@/components/ui";
import { money, useApi } from "@/lib/hooks";

/** A-01: дашборд администратора — очереди, деньги, бонусы, динамика за 14 дней. */
export default function Dashboard() {
  const { data: d, error, loading } = useApi<any>("/dashboard/");
  if (loading && !d) return <Spinner />;
  if (!d) return <ErrorBox error={error} />;
  const queues = [
    ["Объявления на модерации", d.queue_listings, "/moderation"],
    ["Reels на модерации", d.queue_reels, "/moderation?tab=reels"],
    ["Заявки на роли", d.queue_roles, "/roles"],
    ["Жалобы", d.queue_complaints, "/complaints"],
    ["Задания на проверке", d.queue_quests, "/quest-reviews"],
  ];
  const kpi = [
    ["Пользователи", d.users_total.toLocaleString("ru"), `+${d.users_new_24h} за сутки`],
    ["Опубликовано объявлений", d.listings_published, ""],
    ["Выручка за 30 дней", money(d.revenue_30d), `${d.orders_30d} оплат · ${money(d.revenue_24h)} за сутки`],
    ["Активные подписки", d.active_subscriptions, ""],
    ["Кирпичей начислено (30 дн.)", d.bonus_issued_30d.toLocaleString("ru"), `потрачено ${d.bonus_spent_30d.toLocaleString("ru")}`],
  ];
  return (
    <div>
      <PageHeader title="Дашборд" subtitle="Состояние платформы и очереди, требующие внимания" />
      <div className="grid grid-cols-5 gap-3">
        {queues.map(([label, n, href]) => (
          <Link key={label} href={href} className={`rounded-card p-4 ${n ? "bg-ember-tint" : "bg-fog"}`}>
            <div className="text-sm text-graphite">{label}</div>
            <div className={`tabular mt-1 text-3xl font-semibold ${n ? "text-ember" : ""}`}>{n}</div>
          </Link>
        ))}
      </div>
      <div className="mt-6 grid grid-cols-5 gap-3">
        {kpi.map(([label, v, sub]) => (
          <Card key={label}>
            <div className="text-sm text-graphite">{label}</div>
            <div className="tabular mt-1 text-2xl font-semibold">{v}</div>
            {sub ? <div className="mt-1 text-xs text-pewter">{sub}</div> : null}
          </Card>
        ))}
      </div>
      <div className="mt-6 grid grid-cols-3 gap-3">
        <Chart title="Новые пользователи" data={d.series} k="users" />
        <Chart title="Отправлено на модерацию" data={d.series} k="listings" />
        <Chart title="Выручка, сом" data={d.series} k="revenue" />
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
