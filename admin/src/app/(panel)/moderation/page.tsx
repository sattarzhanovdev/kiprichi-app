"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Badge, Button, Card, Empty, ErrorBox, PageHeader, Select, Spinner, Status, Tabs, Textarea, toast } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDate, money, useApi, usePaged } from "@/lib/hooks";

const FLAGS: Record<string, string> = {
  phone_in_text: "Телефон в тексте", link_in_text: "Ссылка в тексте", stop_words: "Стоп-слова",
  price_anomaly: "Аномальная цена для района", no_photos: "Нет фото",
};

/** A-04: модерация объявлений и Reels. Автофлаги — подсказки модератору, не автоотказ. */
export default function Moderation() {
  const [tab, setTab] = useState<"listings" | "reels">("listings");
  useEffect(() => {
    if (location.search.includes("tab=reels")) setTab("reels");
  }, []);
  return (
    <div>
      <PageHeader title="Модерация" subtitle="Объявления и Reels проходят проверку перед публикацией" />
      <Tabs value={tab} onChange={setTab} items={[{ key: "listings", label: "Объявления" }, { key: "reels", label: "Reels" }]} />
      {tab === "listings" ? <Listings /> : <Reels />}
    </div>
  );
}

function Listings() {
  const [status, setStatus] = useState("PENDING");
  const [q, setQ] = useState("");
  const list = usePaged<any>("/moderation/listings/", { status, q });
  const reasons = useApi<any[]>("/api/v1/dictionaries/reject_reason/");
  const [sel, setSel] = useState<any>(null);
  const [reason, setReason] = useState("");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<any>(null);
  useEffect(() => setSel(list.items[0] || null), [list.items]);

  const act = async (act: string) => {
    setBusy(true);
    setError(null);
    try {
      await api(`/moderation/listings/${sel.id}/${act}/`, { method: "POST", body: { reason, comment } });
      toast(act === "approve" ? "Опубликовано" : act === "reject" ? "Отклонено" : "Скрыто");
      setComment("");
      setReason("");
      const rest = list.items.filter((x) => x.id !== sel.id);
      list.setItems(rest);
      setSel(rest[0] || null);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-[380px_1fr] gap-6">
      <div>
        <div className="mb-4 flex gap-2">
          <Select value={status} onChange={(e) => setStatus(e.target.value)} options={[["PENDING", "На модерации"], ["PUBLISHED", "Опубликованные"], ["REJECTED", "Отклонённые"], ["PAUSED", "Снятые"]]} />
          <input placeholder="Поиск" value={q} onChange={(e) => setQ(e.target.value)} className="field w-40 px-3" />
        </div>
        {list.loading && !list.items.length ? <Spinner /> : !list.items.length ? <Empty text="Очередь пуста" /> : (
          <div className="space-y-2">
            {list.items.map((l) => (
              <button key={l.id} onClick={() => setSel(l)} className={`flex w-full gap-3 rounded-card border p-2.5 text-left transition-[background-color,border-color,box-shadow] duration-150 ${sel?.id === l.id ? "border-ember/50 bg-ember-tint shadow-[0_0_0_3px_rgba(233,137,54,0.12)]" : "border-line-soft bg-paper shadow-card hover:border-line"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={l.media[0]?.url} alt="" className="h-16 w-20 shrink-0 rounded-[10px] bg-fog object-cover" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{l.title}</div>
                  <div className="tabular text-sm">{money(l.price, l.currency)}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {l.flags.map((f: string) => <Badge key={f} tone="warning">{FLAGS[f] || f}</Badge>)}
                    {l.version > 1 ? <Badge>v{l.version}</Badge> : null}
                  </div>
                </div>
              </button>
            ))}
            {list.more ? <Button variant="secondary" className="w-full" onClick={list.more}>Ещё</Button> : null}
          </div>
        )}
      </div>
      <div>
        {!sel ? <Empty text="Выберите объявление" /> : (
          <Card className="p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2"><Status s={sel.status} />{sel.is_verified ? <Badge tone="ember">Проверенный автор</Badge> : null}</div>
                <h2 className="mt-2.5 text-[22px] font-semibold leading-7">{sel.title}</h2>
                <div className="mt-1 text-sm text-pewter">{sel.category_name} · {sel.deal_type_name} · {[sel.city, sel.district ? `${sel.district} р-н` : null, sel.address].filter(Boolean).join(", ")}</div>
                <Link href={`/listings/${sel.id}`} className="mt-1 inline-block text-sm font-medium text-ember-ink transition-opacity hover:opacity-75">Открыть полную страницу объекта ›</Link>
              </div>
              <div className="text-right">
                <div className="tabular text-2xl font-semibold">{money(sel.price, sel.currency)}</div>
                {sel.price_m2_usd ? <div className="tabular text-sm text-graphite">{money(sel.price_m2_usd, "USD")}/м²</div> : null}
              </div>
            </div>
            {sel.flags.length ? (
              <div className="mt-4 rounded-xl bg-warning-tint px-4 py-3 text-sm text-warning">
                <b>Автопроверка:</b> {sel.flags.map((f: string) => FLAGS[f] || f).join(", ")}
              </div>
            ) : null}
            <div className="mt-4 grid grid-cols-4 gap-2">
              {sel.media.map((m: any) => (
                // eslint-disable-next-line @next/next/no-img-element
                <a key={m.id} href={m.url} target="_blank" rel="noreferrer"><img src={m.url} alt="" className={`aspect-[4/3] w-full rounded-[10px] bg-fog transition-opacity hover:opacity-90 ${m.kind === "plan" ? "object-contain" : "object-cover"}`} /></a>
              ))}
            </div>
            <p className="mt-4 whitespace-pre-line text-sm">{sel.description || <span className="text-steel">Без описания</span>}</p>
            <div className="mt-4 grid grid-cols-3 gap-x-6 gap-y-1 text-sm">
              {(sel.attributes_list || []).map((a: any) => (
                <div key={a.label} className="flex justify-between gap-3 border-b border-hairline py-1.5"><span className="text-graphite">{a.label}</span><span className="text-right">{a.value}</span></div>
              ))}
            </div>
            <div className="mt-5 rounded-xl bg-fog px-4 py-3 text-sm">
              <Link href={`/users/${sel.author.id}`} className="font-semibold transition-colors hover:text-ember-ink">{sel.author.name}</Link> · {sel.author.phone} · {sel.author.type}
              <div className="mt-1 text-graphite">Всего объявлений: {sel.author_listings} · отклонено: {sel.author_rejected} · жалоб на это объявление: {sel.complaints}</div>
              <div className="text-xs text-pewter">Отправлено {fmtDate(sel.submitted_at)}</div>
            </div>
            <ErrorBox error={error} />
            {sel.status === "PENDING" ? (
              <div className="mt-5 space-y-3">
                <div className="grid grid-cols-2 gap-4">
                  <Select value={reason} onChange={(e) => setReason(e.target.value)} options={[["", "Причина отказа…"], ...((reasons.data || []).map((r: any) => [r.code, r.name]) as [string, string][])]} />
                  <Textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Комментарий автору (необязательно)" className="min-h-10" />
                </div>
                <div className="flex gap-2">
                  <Button onClick={() => act("approve")} loading={busy}>Опубликовать</Button>
                  <Button variant="danger" onClick={() => act("reject")} disabled={!reason || busy}>Отклонить</Button>
                </div>
              </div>
            ) : sel.status === "PUBLISHED" ? (
              <div className="mt-5 flex gap-2">
                <Textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Причина скрытия" className="min-h-10" />
                <Button variant="danger" onClick={() => act("hide")} disabled={!comment || busy}>Скрыть</Button>
              </div>
            ) : sel.rejection_comment ? <div className="mt-4 text-sm text-danger">Комментарий отказа: {sel.rejection_comment}</div> : null}
          </Card>
        )}
      </div>
    </div>
  );
}

function Reels() {
  const [status, setStatus] = useState("PENDING");
  const list = usePaged<any>("/moderation/reels/", { status });
  const [comment, setComment] = useState<Record<string, string>>({});
  const act = async (r: any, a: string) => {
    try {
      await api(`/moderation/reels/${r.id}/${a}/`, { method: "POST", body: { comment: comment[r.id] || "" } });
      toast("Готово");
      list.setItems(list.items.filter((x) => x.id !== r.id));
    } catch (e: any) {
      toast(e.message);
    }
  };
  return (
    <div>
      <div className="mb-4 w-60"><Select value={status} onChange={(e) => setStatus(e.target.value)} options={[["PENDING", "На модерации"], ["PUBLISHED", "Опубликованные"], ["REJECTED", "Отклонённые"], ["HIDDEN", "Скрытые"]]} /></div>
      {list.loading ? <Spinner /> : !list.items.length ? <Empty text="Очередь пуста" /> : (
        <div className="grid grid-cols-4 gap-4">
          {list.items.map((r) => (
            <Card key={r.id} className="p-3">
              {r.kind === "video" ? (
                <video src={r.url} poster={r.poster} controls className="aspect-[9/16] w-full rounded-[10px] bg-carbon object-cover" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.url} alt="" className="aspect-[9/16] w-full rounded-[10px] bg-carbon object-cover" />
              )}
              <div className="mt-3 text-sm font-medium">{r.caption || "Без подписи"}</div>
              <div className="text-xs text-pewter">{r.author.name} · {r.listing?.title || "без объекта"} · {fmtDate(r.created_at)}</div>
              {status === "PENDING" ? (
                <>
                  <input value={comment[r.id] || ""} onChange={(e) => setComment({ ...comment, [r.id]: e.target.value })} placeholder="Комментарий" className="mt-2 field w-full px-3" />
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" onClick={() => act(r, "approve")}>Опубликовать</Button>
                    <Button size="sm" variant="danger" onClick={() => act(r, "reject")}>Отклонить</Button>
                  </div>
                </>
              ) : status === "PUBLISHED" ? <Button size="sm" variant="danger" className="mt-2" onClick={() => act(r, "hide")}>Скрыть</Button> : null}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
