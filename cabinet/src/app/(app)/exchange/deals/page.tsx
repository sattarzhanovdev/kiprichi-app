"use client";
import Link from "next/link";
import { useState } from "react";

import { Badge, Button, Card, Empty, ErrorBox, PageHeader, Spinner, Tabs } from "@/components/ui";
import { fmtDate, requestLine, usePaged } from "@/lib/hooks";

const ST: Record<string, [string, "success" | "warning" | "danger" | "neutral"]> = {
  DELIVERED: ["Передан", "success"], AWAITING_CONSENT: ["Ждём согласия", "warning"], DECLINED: ["Клиент отказал · возврат", "danger"], EXPIRED: ["Нет ответа · возврат", "neutral"],
};

/** Покупки и продажи на бирже со статусом каждого контакта. */
export default function Deals() {
  const [side, setSide] = useState<"bought" | "sold">("bought");
  const list = usePaged<any>("/exchange/purchases/", { side });
  return (
    <div>
      <PageHeader title="Покупки и продажи" subtitle="Статус передачи каждого контакта и движение денег" />
      <Tabs value={side} onChange={setSide} items={[{ key: "bought", label: "Я купил" }, { key: "sold", label: "Я продал" }]} />
      <ErrorBox error={list.error} />
      {list.loading && !list.items.length ? <Spinner /> : !list.items.length ? <Empty text={side === "bought" ? "Покупок пока нет — загляните в каталог баз" : "Продаж пока нет"} /> : (
        <div className="space-y-3">
          {list.items.map((p) => (
            <Card key={p.id}>
              <div className="mb-2 flex items-start justify-between">
                <div>
                  <Link href={`/exchange/offers/${p.offer.id}`} className="font-semibold hover:text-ember">{p.offer.title}</Link>
                  <div className="text-xs text-pewter">{side === "bought" ? "Продавец" : "Покупатель"}: {p.counterparty} · {fmtDate(p.created_at)}</div>
                </div>
                <div className="text-right">
                  <div className="tabular font-semibold">{Number(p.total) ? `${Math.round(Number(p.total)).toLocaleString("ru-RU")} сом` : "Бесплатно"}</div>
                  <div className="text-xs text-pewter">передано {p.counts.DELIVERED} · ждём {p.counts.AWAITING_CONSENT} · возврат {p.counts.DECLINED + p.counts.EXPIRED}</div>
                </div>
              </div>
              <div className="divide-y divide-[#eef0f3] rounded-lg border border-[#eef0f3]">
                {p.items.map((it: any) => (
                  <div key={it.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <div className="min-w-0 flex-1">
                      {it.contact ? (side === "bought"
                        ? <Link href={`/clients/${it.contact.id}`} className="font-medium text-ember">{it.contact.name} · {it.contact.phone}</Link>
                        : <span className="font-medium">{it.contact.name}</span>) : null}
                      <div className="truncate text-xs text-graphite">{requestLine(it.summary)}</div>
                    </div>
                    {it.status === "AWAITING_CONSENT" && it.consent_expires_at ? <span className="text-xs text-pewter">до {fmtDate(it.consent_expires_at, false)}</span> : null}
                    {side === "sold" && it.status === "DELIVERED" && Number(it.price) ? <span className="tabular text-xs text-success">+{Math.round(Number(it.price) - Number(it.commission)).toLocaleString("ru-RU")} сом</span> : null}
                    <Badge tone={ST[it.status]?.[1] || "neutral"}>{ST[it.status]?.[0] || it.status}</Badge>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
      {list.more ? <div className="mt-3 text-center"><Button variant="secondary" onClick={list.more}>Показать ещё</Button></div> : null}
    </div>
  );
}
