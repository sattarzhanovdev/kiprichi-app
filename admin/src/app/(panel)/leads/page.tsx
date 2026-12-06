"use client";
import Link from "next/link";
import { useState } from "react";

import { Icon } from "@/components/Icons";
import { Badge, Button, PageHeader, Spinner, Table, Tabs, Td } from "@/components/ui";
import { fmtDate, money, useApi, usePaged } from "@/lib/hooks";
import { STAGE } from "@/lib/ru";

const STAGE_COLOR: Record<string, string> = {
  NEW: "#f5a524", FIRST_CONTACT: "#4f8cf7", VIEWING: "#8b5cf6", NEGOTIATION: "#ff5900", WON: "#12b76a", LOST: "#98a2b3",
};

function ago(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return `${Math.max(m, 1)} мин назад`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ч назад`;
  return fmtDate(iso, false);
}

/** Канбан-воронка: колонки по этапам, карточки лидов. */
function Board({ q }: { q: string }) {
  const b = useApi<any>("/leads/board/", { q });
  if (b.loading && !b.data) return <Spinner />;
  return (
    <div className="kp-scroll -mx-6 overflow-x-auto px-6 pb-4">
      <div className="flex min-w-max gap-3">
        {(b.data?.columns || []).map((c: any) => (
          <div key={c.stage} className="flex w-[272px] shrink-0 flex-col rounded-xl bg-[#e8ebf0]">
            <div className="rounded-t-xl border-t-[3px] bg-white px-3 py-2.5" style={{ borderTopColor: STAGE_COLOR[c.stage] }}>
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold uppercase tracking-wide">{STAGE[c.stage]?.[0]}</span>
                <span className="rounded-full bg-[#f0f2f5] px-2 text-xs font-semibold leading-5 text-graphite">{c.count}</span>
              </div>
              <div className="mt-0.5 text-xs text-pewter">{c.amount ? `Сумма: ${money(c.amount, "USD")}` : c.count ? `${c.count} ${c.count === 1 ? "лид" : c.count < 5 ? "лида" : "лидов"}` : "Пусто"}</div>
            </div>
            <div className="kp-scroll flex max-h-[calc(100vh-290px)] flex-col gap-2 overflow-y-auto p-2">
              {c.items.map((l: any) => (
                <div key={l.id} className="rounded-lg border border-[#e3e6ec] bg-white p-3 shadow-[0_1px_2px_rgba(16,24,40,0.06)]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-[13.5px] font-semibold">{l.contact.name}</div>
                      <div className="flex items-center gap-1 text-xs text-pewter"><Icon name="phone" size={11} />{l.contact.phone}</div>
                    </div>
                    <span className="shrink-0 text-[11px] text-steel">{ago(l.created_at)}</span>
                  </div>
                  {l.listing ? (
                    <Link href={`/listings/${l.listing.id}`} className="mt-2 flex items-center gap-1.5 truncate rounded-md bg-[#f5f6f8] px-2 py-1 text-xs text-ink hover:text-ember">
                      <Icon name="building" size={12} className="shrink-0 text-steel" /><span className="truncate">{l.listing.title}</span>
                    </Link>
                  ) : null}
                  <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                    <span className="truncate rounded bg-[#eef4ff] px-1.5 py-0.5 text-[#3563c9]">{l.source}</span>
                    {l.deal_amount ? <span className="font-semibold text-success">{money(l.deal_amount, "USD")}</span> : null}
                  </div>
                  <div className="mt-2 flex items-center gap-2 border-t border-[#f0f2f5] pt-2 text-xs text-graphite">
                    <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1d2330] text-[10px] font-semibold text-white">{(l.responsible || l.workspace || "?")[0]}</div>
                    <span className="truncate">{l.responsible || "Не назначен"} · {l.workspace}</span>
                  </div>
                  {l.lost_reason ? <div className="mt-1.5 text-xs text-danger">{l.lost_reason}</div> : null}
                </div>
              ))}
              {c.count > c.items.length ? <div className="py-1 text-center text-xs text-pewter">и ещё {c.count - c.items.length}</div> : null}
              {!c.items.length ? <div className="py-6 text-center text-xs text-pewter">Нет лидов</div> : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ListView({ q }: { q: string }) {
  const [stage, setStage] = useState("");
  const list = usePaged<any>("/leads/", { stage, q });
  return (
    <>
      <Tabs value={stage} onChange={setStage} items={[{ key: "", label: "Все" }, { key: "NEW", label: "Новые" }, { key: "FIRST_CONTACT,VIEWING,NEGOTIATION", label: "В работе" }, { key: "WON", label: "Сделки" }, { key: "LOST", label: "Проигранные" }]} />
      {list.loading && !list.items.length ? <Spinner /> : (
        <Table head={["Клиент", "Этап", "Откуда", "Кто ведёт", "Объект", "Сумма", "Создан"]} empty={!list.items.length}>
          {list.items.map((l) => (
            <tr key={l.id}>
              <Td><div className="font-medium">{l.contact.name}</div><div className="text-xs text-pewter">{l.contact.phone}</div></Td>
              <Td><Badge tone={STAGE[l.stage]?.[1]}>{STAGE[l.stage]?.[0] || l.stage}</Badge>{l.lost_reason ? <div className="mt-1 text-xs text-graphite">{l.lost_reason}</div> : null}</Td>
              <Td>{l.source}</Td>
              <Td><div>{l.workspace}</div>{l.responsible ? <div className="text-xs text-pewter">{l.responsible}</div> : null}</Td>
              <Td>{l.listing ? <Link href={`/listings/${l.listing.id}`} className="text-ember hover:underline">{l.listing.title}</Link> : <span className="text-steel">—</span>}</Td>
              <Td className="tabular whitespace-nowrap">{l.deal_amount ? money(l.deal_amount, "USD") : "—"}</Td>
              <Td className="whitespace-nowrap">{fmtDate(l.created_at)}</Td>
            </tr>
          ))}
        </Table>
      )}
      {list.more ? <Button variant="secondary" className="mt-4" onClick={list.more}>Показать ещё</Button> : null}
    </>
  );
}

/** Все обращения клиентов в CRM риелторов и агентств: воронка или список. */
export default function Leads() {
  const [view, setView] = useState<"board" | "list">("board");
  const [q, setQ] = useState("");
  const btn = (on: boolean) => `flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium ${on ? "bg-[#1d2330] text-white" : "text-graphite hover:bg-[#f5f6f8]"}`;
  return (
    <div>
      <PageHeader title="Лиды и сделки" subtitle="Обращения клиентов к риелторам и агентствам на платформе"
        actions={
          <div className="flex items-center gap-3">
            <div className="relative">
              <Icon name="search" size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-steel" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Имя или телефон клиента" className="h-9 w-64 rounded-lg border border-[#d9dde5] bg-white pl-8 pr-3 text-sm outline-none focus:border-ember" />
            </div>
            <div className="flex rounded-lg border border-[#e3e6ec] bg-white p-0.5">
              <button className={btn(view === "board")} onClick={() => setView("board")}><Icon name="kanban" size={15} />Воронка</button>
              <button className={btn(view === "list")} onClick={() => setView("list")}><Icon name="list" size={15} />Список</button>
            </div>
          </div>
        } />
      {view === "board" ? <Board q={q} /> : <ListView q={q} />}
    </div>
  );
}
