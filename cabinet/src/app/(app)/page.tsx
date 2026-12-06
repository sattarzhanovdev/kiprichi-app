"use client";
import Link from "next/link";

import { useCab } from "@/components/Shell";
import { Badge, Card, ErrorBox, PageHeader, Spinner, Stat } from "@/components/ui";
import { patch } from "@/lib/api";
import { SOURCE_TAG, STAGES, ago, fmtDate, useApi } from "@/lib/hooks";

const STATS: [string, string][] = [["impressions", "Показы"], ["views", "Просмотры"], ["contacts", "Обращения"], ["leads", "Новые лиды"]];

/** W-03: дашборд — неделя в цифрах, новые лиды, задачи на сегодня, тариф и баланс. */
export default function Dashboard() {
  const { me, cabinet, can } = useCab();
  const d = useApi<any>("/analytics/portfolio/", { period: 7 });
  const leads = useApi<any>("/crm/leads/", { stage: "NEW", page_size: 5 });
  const tasks = useApi<any>("/crm/tasks/", { filter: "today" });
  const wallet = useApi<any>(can("billing") ? "/exchange/wallet/" : null, { page_size: 1 });
  const data = d.data;
  const first = me.name?.split(/\s+/)[0];

  return (
    <div>
      <PageHeader title={first ? `Здравствуйте, ${first}!` : "Добрый день!"} subtitle={cabinet.title}
        actions={<><Link href="/leads?new=1" className="inline-flex h-9 items-center rounded-lg bg-ember px-4 text-sm font-semibold text-white hover:bg-ember-pressed">Зафиксировать обращение</Link></>} />
      <ErrorBox error={d.error} />
      {!data && d.loading ? <Spinner /> : null}
      {data ? (
        <>
          <div className="grid grid-cols-4 gap-3">
            {STATS.map(([k, label]) => {
              const cur = data.current?.[k] ?? 0;
              const prev = data.previous?.[k] ?? 0;
              const diff = cur - prev;
              return <Stat key={k} label={label} value={cur.toLocaleString("ru-RU")}
                hint={diff === 0 ? "без изменений" : `${diff > 0 ? "+" : ""}${diff.toLocaleString("ru-RU")} к прошлой неделе`}
                tone={diff > 0 ? "up" : diff < 0 ? "down" : "flat"} />;
            })}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-4">
            <Card className="col-span-2">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-semibold">Новые лиды</h2>
                <Link href="/leads" className="text-sm text-ember">Все {data.new_leads_open ? data.new_leads_open : ""} →</Link>
              </div>
              {leads.data?.results?.length ? leads.data.results.map((l: any) => (
                <Link key={l.id} href={`/leads/${l.id}`} className="flex items-center gap-3 border-t border-[#eef0f3] py-2.5 first:border-0 hover:bg-[#fafbfc]">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{l.contact.name}</div>
                    <div className="truncate text-xs text-pewter">{l.summary || l.listing_title || l.property_title || "Без описания"}</div>
                  </div>
                  <Badge tone="ember">{SOURCE_TAG[l.source] || l.source_label}</Badge>
                  <span className="w-24 text-right text-xs text-pewter">{ago(l.created_at)}</span>
                </Link>
              )) : <p className="py-6 text-center text-sm text-graphite">Новых лидов нет — все обращения разобраны</p>}
            </Card>
            <div className="space-y-4">
              <Card>
                <div className="text-[13px] text-graphite">{data.subscription ? `Тариф ${data.subscription.plan_name}` : "Тариф не подключён"}</div>
                {data.quota ? (
                  <>
                    <div className="tabular mt-1 text-lg font-semibold">{data.quota.used} из {data.quota.limit} объявлений</div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded bg-fog"><div className="h-full bg-ember" style={{ width: `${Math.min(100, (data.quota.used / Math.max(1, data.quota.limit)) * 100)}%` }} /></div>
                  </>
                ) : null}
                {data.subscription ? <div className="mt-2 text-xs text-pewter">До {fmtDate(data.subscription.ends_at, false)}</div> : null}
              </Card>
              {wallet.data ? (
                <Card>
                  <div className="text-[13px] text-graphite">Баланс для биржи контактов</div>
                  <div className="tabular mt-1 text-lg font-semibold">{Math.round(Number(wallet.data.balance)).toLocaleString("ru-RU")} сом</div>
                  <Link href="/exchange/wallet" className="mt-1 inline-block text-sm text-ember">Пополнить →</Link>
                </Card>
              ) : null}
              <Card>
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="font-semibold">Задачи на сегодня</h2>
                  <Link href="/tasks" className="text-sm text-ember">{tasks.data ? `${tasks.data.counts.today_done} из ${tasks.data.counts.today}` : ""} →</Link>
                </div>
                {tasks.data?.counts?.overdue ? <div className="mb-2 text-xs text-danger">Просрочено: {tasks.data.counts.overdue}</div> : null}
                {tasks.data?.results?.length ? tasks.data.results.map((t: any) => (
                  <label key={t.id} className="flex items-center gap-2 py-1.5 text-sm">
                    <input type="checkbox" checked={t.done} onChange={async () => { await patch(`/crm/tasks/${t.id}/`, { done: !t.done }); tasks.reload(); }} className="accent-[#ff5900]" />
                    <span className={t.done ? "text-steel line-through" : ""}>{t.title}</span>
                  </label>
                )) : <p className="text-sm text-graphite">На сегодня задач нет</p>}
              </Card>
            </div>
          </div>
          {data.overview?.stages ? (
            <Card className="mt-4">
              <h2 className="mb-3 font-semibold">Воронка</h2>
              <div className="grid grid-cols-6 gap-2">
                {Object.keys(STAGES).map((s) => (
                  <Link key={s} href={`/leads?stage=${s}`} className="rounded-lg bg-[#f7f8fa] px-3 py-2 hover:bg-ember-tint">
                    <div className="text-xs text-pewter">{STAGES[s]}</div>
                    <div className="tabular text-lg font-semibold">{data.overview.stages[s] || 0}</div>
                  </Link>
                ))}
              </div>
            </Card>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
