"use client";
import Link from "next/link";
import { useState } from "react";

import { Icon } from "@/components/Icons";
import { Button, PageHeader, Spinner, Status, Table, Tabs, Td, toast } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDate, usePaged } from "@/lib/hooks";

/** A-05: жалобы и апелляции. Подтверждение скрывает объект, восстановление — возвращает. */
export default function Complaints() {
  const [status, setStatus] = useState("NEW,IN_PROGRESS,APPEAL");
  const list = usePaged<any>("/complaints/", { status });
  const [decision, setDecision] = useState<Record<string, string>>({});
  const act = async (c: any, a: string) => {
    try {
      const r = await api(`/complaints/${c.id}/${a}/`, { method: "POST", body: { decision: decision[c.id] || "" } });
      list.setItems(list.items.map((x) => (x.id === c.id ? r : x)));
      toast("Готово");
    } catch (e: any) {
      toast(e.message);
    }
  };
  const targetLink = (t: any) => (t.type === "listing" ? `/listings/${t.id}` : t.type === "reel" ? "/reels" : t.account_id ? `/users/${t.account_id}` : "#");
  const TYPE: Record<string, string> = { listing: "Объявление", reel: "Reels", profile: "Профиль специалиста", comment: "Комментарий" };
  return (
    <div>
      <PageHeader title="Жалобы" subtitle="На объявления, Reels, комментарии и профили специалистов" />
      <Tabs value={status} onChange={setStatus} items={[{ key: "NEW,IN_PROGRESS,APPEAL", label: "Открытые" }, { key: "CONFIRMED", label: "Подтверждённые" }, { key: "DISMISSED,RESTORED", label: "Закрытые" }]} />
      {list.loading && !list.items.length ? <Spinner /> : (
        <Table head={["Объект", "Причина", "Автор жалобы", "Статус", "Решение", ""]} empty={!list.items.length}>
          {list.items.map((c) => (
            <tr key={c.id}>
              <Td>
                {c.target ? (
                  <Link href={targetLink(c.target)} className="group flex items-center gap-3">
                    <div className="h-14 w-16 shrink-0 overflow-hidden rounded-[10px] bg-fog">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {c.target.cover ? <img src={c.target.cover} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-mist"><Icon name={c.target.type === "profile" ? "user" : "home"} size={20} /></div>}
                    </div>
                    <div className="min-w-0">
                      <div className="max-w-56 truncate font-medium group-hover:text-ember-ink">{c.target.title || "—"}</div>
                      <div className="text-xs text-pewter">{TYPE[c.target.type]} · жалоб на него: {c.same_target}</div>
                      <div className="text-xs font-medium text-ember-ink">Открыть ›</div>
                    </div>
                  </Link>
                ) : "—"}
              </Td>
              <Td><div className="min-w-44">{c.reason}</div>{c.comment ? <div className="max-w-xs text-xs text-graphite">{c.comment}</div> : null}</Td>
              <Td><div>{c.author.name}</div><div className="text-xs text-pewter">{c.author.phone} · {fmtDate(c.created_at)}</div></Td>
              <Td><Status s={c.status} />{c.handled_by ? <div className="mt-1 text-xs text-pewter">{c.handled_by}</div> : null}</Td>
              <Td>
                {["NEW", "IN_PROGRESS", "APPEAL", "CONFIRMED"].includes(c.status) ? (
                  <input value={decision[c.id] ?? c.decision ?? ""} onChange={(e) => setDecision({ ...decision, [c.id]: e.target.value })} placeholder="Комментарий решения" className="field w-56 px-3" />
                ) : <span className="text-sm">{c.decision}</span>}
              </Td>
              <Td className="whitespace-nowrap">
                <div className="flex gap-2">
                  {c.status === "NEW" ? <Button size="sm" variant="secondary" onClick={() => act(c, "take")}>Взять</Button> : null}
                  {["NEW", "IN_PROGRESS", "APPEAL"].includes(c.status) ? <Button size="sm" variant="danger" onClick={() => act(c, "confirm")}>Подтвердить и скрыть</Button> : null}
                  {["NEW", "IN_PROGRESS", "APPEAL"].includes(c.status) ? <Button size="sm" variant="secondary" onClick={() => act(c, "dismiss")}>Отклонить</Button> : null}
                  {c.status === "CONFIRMED" ? <Button size="sm" variant="secondary" onClick={() => act(c, "restore")}>Восстановить</Button> : null}
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      )}
      {list.more ? <Button variant="secondary" className="mt-4" onClick={list.more}>Показать ещё</Button> : null}
    </div>
  );
}
