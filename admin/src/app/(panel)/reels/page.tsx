"use client";
import Link from "next/link";
import { useState } from "react";

import { Icon } from "@/components/Icons";
import { Button, Card, Empty, PageHeader, Spinner, Status, Tabs, toast } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDate, usePaged } from "@/lib/hooks";

/** Все Reels платформы: видео, автор, объект и статистика. */
export default function Reels() {
  const [status, setStatus] = useState("");
  const [play, setPlay] = useState<any | null>(null);
  const list = usePaged<any>("/reels/", { status });
  const remove = async (r: any) => {
    const comment = window.prompt(`Удалить Reels «${r.caption || "без подписи"}»? Он будет удалён полностью, без возможности восстановить. Автор получит уведомление.\n\nПричина для автора (необязательно):`, "");
    if (comment === null) return;
    try {
      await api(`/moderation/reels/${r.id}/delete/`, { method: "POST", body: { comment } });
      toast("Reels удалён");
      list.reload();
    } catch (e: any) {
      toast(e?.message || "Не удалось удалить");
    }
  };
  return (
    <div>
      <PageHeader title="Reels" subtitle={list.count !== null ? `Всего: ${list.count}` : "Короткие видео объектов"} />
      <Tabs value={status} onChange={setStatus} items={[{ key: "", label: "Все" }, { key: "PUBLISHED", label: "Опубликованы" }, { key: "PENDING", label: "На проверке" }, { key: "REJECTED,HIDDEN", label: "Отклонены и скрыты" }]} />
      {list.loading && !list.items.length ? <Spinner /> : !list.items.length ? <Empty text="Reels пока нет" /> : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-5">
          {list.items.map((r) => (
            <Card key={r.id} className="group/reel flex flex-col overflow-hidden p-0 transition-shadow duration-200 hover:shadow-lift">
              <button onClick={() => setPlay(r)} className="relative block w-full overflow-hidden bg-carbon">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {r.poster ? <img src={r.poster} alt="" className="aspect-[9/16] w-full object-cover transition-transform duration-500 ease-[var(--ease-apple)] group-hover/reel:scale-[1.02]" /> : <div className="aspect-[9/16]" />}
                <span className="absolute inset-0 flex items-center justify-center bg-gradient-to-t from-black/25 via-transparent to-transparent"><span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/80 pl-0.5 text-carbon shadow-lift backdrop-blur-md transition-transform duration-200 group-hover/reel:scale-105"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg></span></span>
                <span className="absolute left-2.5 top-2.5"><Status s={r.status} /></span>
              </button>
              <div className="flex flex-1 flex-col p-3.5">
                <div className="line-clamp-2 text-sm font-medium">{r.caption || "Без подписи"}</div>
                <div className="mt-1 text-xs text-pewter">{r.author.name} · {fmtDate(r.created_at, false)}</div>
                {r.listing ? <Link href={`/listings/${r.listing.id}`} className="mt-1 block truncate text-xs font-medium text-ember-ink transition-opacity hover:opacity-75">{r.listing.title} ›</Link> : null}
                <div className="tabular mt-3 flex gap-3 text-xs text-steel">{([["eye", r.views, "Просмотры"], ["heart", r.likes, "Лайки"], ["bookmark", r.saves, "Сохранения"], ["pointer", r.clicks, "Переходы"]] as const).map(([ic, n, t]) => <span key={ic} title={t} className="flex items-center gap-1"><Icon name={ic} size={13} />{n}</span>)}</div>
                <div className="mt-auto pt-3"><Button size="sm" variant="danger" className="w-full" onClick={() => remove(r)}>Удалить</Button></div>
              </div>
            </Card>
          ))}
        </div>
      )}
      {list.more ? <Button variant="secondary" className="mt-4" onClick={list.more}>Показать ещё</Button> : null}
      {play ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-carbon/90 backdrop-blur-sm animate-fade" onClick={() => setPlay(null)}>
          <video src={play.url} poster={play.poster} controls autoPlay className="max-h-[90vh] animate-rise rounded-[20px] shadow-pop" onClick={(e) => e.stopPropagation()} />
        </div>
      ) : null}
    </div>
  );
}
