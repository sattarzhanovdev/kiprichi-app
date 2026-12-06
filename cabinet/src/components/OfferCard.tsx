"use client";
import Link from "next/link";

import { fmtDate } from "@/lib/hooks";

import { Badge, Card, Status } from "./ui";

export function OfferCard({ o }: { o: any }) {
  const free = Number(o.price_per_contact) === 0;
  return (
    <Link href={`/exchange/offers/${o.id}`}>
      <Card className="h-full transition-colors hover:border-ember">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate font-semibold">{o.title}</div>
            <div className="mt-0.5 text-xs text-pewter">{o.mine ? (o.recipient ? `Для ${o.recipient.name}` : "На бирже") : o.seller} · {fmtDate(o.created_at, false)}{o.city ? ` · ${o.city}` : ""}</div>
          </div>
          <div className="shrink-0 text-right">
            <div className="tabular text-lg font-semibold">{free ? "Бесплатно" : `${Math.round(Number(o.price_per_contact)).toLocaleString("ru-RU")} сом`}</div>
            {!free ? <div className="text-[11px] text-pewter">за контакт</div> : null}
          </div>
        </div>
        {o.description ? <p className="mt-2 line-clamp-2 text-sm text-graphite">{o.description}</p> : null}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Badge tone="ember">{o.available} доступно</Badge>
          <Badge tone="success">{o.consented} с согласием</Badge>
          {o.sold ? <Badge>{o.sold} продано</Badge> : null}
          {o.mine || o.status !== "ACTIVE" ? <span className="ml-auto"><Status s={o.status === "CLOSED" ? "DONE" : o.status === "CANCELLED" ? "ARCHIVED" : "ACTIVE"} /></span> : null}
        </div>
      </Card>
    </Link>
  );
}
