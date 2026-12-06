"use client";
import Link from "next/link";
import { useState } from "react";

import { Button, Card, PageHeader, Spinner, Status, Tabs } from "@/components/ui";
import { fmtDate, usePaged } from "@/lib/hooks";

/** Все Reels платформы: видео, автор, объект и статистика. */
export default function Reels() {
  const [status, setStatus] = useState("");
  const [play, setPlay] = useState<any | null>(null);
  const list = usePaged<any>("/reels/", { status });
  return (
    <div>
      <PageHeader title="Reels" subtitle={list.count !== null ? `Всего: ${list.count}` : "Короткие видео объектов"} />
      <Tabs value={status} onChange={setStatus} items={[{ key: "", label: "Все" }, { key: "PUBLISHED", label: "Опубликованы" }, { key: "PENDING", label: "На проверке" }, { key: "REJECTED,HIDDEN", label: "Отклонены и скрыты" }]} />
      {list.loading && !list.items.length ? <Spinner /> : !list.items.length ? <Card className="p-10 text-center text-graphite">Reels пока нет</Card> : (
        <div className="grid grid-cols-5 gap-4">
          {list.items.map((r) => (
            <Card key={r.id} className="overflow-hidden p-0">
              <button onClick={() => setPlay(r)} className="relative block w-full bg-carbon">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {r.poster ? <img src={r.poster} alt="" className="aspect-[9/16] w-full object-cover" /> : <div className="aspect-[9/16]" />}
                <span className="absolute inset-0 flex items-center justify-center"><span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/85 pl-1 text-xl">▶</span></span>
                <span className="absolute left-2 top-2"><Status s={r.status} /></span>
              </button>
              <div className="p-3">
                <div className="line-clamp-2 text-sm font-medium">{r.caption || "Без подписи"}</div>
                <div className="mt-1 text-xs text-graphite">{r.author.name} · {fmtDate(r.created_at, false)}</div>
                {r.listing ? <Link href={`/listings/${r.listing.id}`} className="mt-1 block truncate text-xs font-medium text-ember hover:underline">{r.listing.title} →</Link> : null}
                <div className="mt-2 flex gap-3 text-xs text-graphite"><span>👁 {r.views}</span><span>♥ {r.likes}</span><span>★ {r.saves}</span><span>↗ {r.clicks}</span></div>
              </div>
            </Card>
          ))}
        </div>
      )}
      {list.more ? <Button variant="secondary" className="mt-4" onClick={list.more}>Показать ещё</Button> : null}
      {play ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85" onClick={() => setPlay(null)}>
          <video src={play.url} poster={play.poster} controls autoPlay className="max-h-[90vh] rounded-card" onClick={(e) => e.stopPropagation()} />
        </div>
      ) : null}
    </div>
  );
}
