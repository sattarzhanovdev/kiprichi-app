"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { fullPrice } from "@/components/ListingBits";
import { TileMap } from "@/components/TileMap";
import { Badge, Button, Card, ErrorBox, Modal, Spinner, Status, Textarea, toast } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDate, money, useApi } from "@/lib/hooks";
import { ACTIONS, ru } from "@/lib/ru";

const FLAGS: Record<string, string> = {
  phone_in_text: "Телефон в тексте", link_in_text: "Ссылка в тексте", stop_words: "Запрещённые слова",
  price_anomaly: "Необычная цена для района", no_photos: "Нет фото",
};

const GRID: Record<number, string> = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3 grid-rows-2", 4: "grid-cols-4 grid-rows-2", 5: "grid-cols-4 grid-rows-2" };
const span = (n: number, i: number) => (n >= 3 && i === 0 ? "col-span-2 row-span-2" : n === 4 && i === 1 ? "col-span-2" : "");

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-card bg-fog px-4 py-3">
      <div className="text-xs text-graphite">{label}</div>
      <div className="tabular mt-0.5 text-xl font-semibold">{value}</div>
    </div>
  );
}

function Section({ title, children, extra }: { title: string; children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <Card className="p-6">
      <div className="mb-4 flex items-center justify-between"><h2 className="text-[17px] font-semibold">{title}</h2>{extra}</div>
      {children}
    </Card>
  );
}

/** Полная карточка объявления для админа: фото, описание, параметры, автор, жалобы, Reels, история. */
export default function ListingPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const q = useApi<any>(`/listings/${id}/`);
  const [photo, setPhoto] = useState<number | null>(null);
  const [modal, setModal] = useState<null | "hide" | "restore">(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<any>(null);
  const pin = useMemo(() => (q.data?.lat && q.data?.lng ? [{ id: q.data.id, lat: q.data.lat, lng: q.data.lng, label: q.data.location_approximate ? "Примерно здесь" : "Здесь" }] : []), [q.data]);
  if (q.loading && !q.data) return <Spinner />;
  if (!q.data) return <ErrorBox error={q.error} />;
  const l = q.data;
  const photos = (l.media || []).filter((m: any) => m.url);
  const facts = [l.category_name, l.deal_type_name, l.rooms ? `${l.rooms}-комн.` : null, l.area ? `${Number(l.area).toLocaleString("ru-RU")} м²` : null,
    l.floor ? `${l.floor}${l.floors_total ? ` из ${l.floors_total}` : ""} этаж` : null].filter(Boolean);

  const doAction = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api(`/listings/${id}/`, { method: "POST", body: { action: modal, comment } });
      q.setData(r);
      toast(modal === "hide" ? "Объявление скрыто" : "Объявление снова опубликовано");
      setModal(null);
      setComment("");
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <button onClick={() => router.back()} className="text-sm font-medium text-ember-ink transition-opacity hover:opacity-75">‹ Назад</button>

      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Status s={l.status} />
            {l.is_verified ? <Badge tone="ember">Проверенный автор</Badge> : null}
            {l.complaints ? <Badge tone="danger">Жалоб: {l.complaints}</Badge> : null}
          </div>
          <h1 className="mt-2 text-[28px] font-semibold leading-9 tracking-[-0.022em]">{l.title || "Без названия"}</h1>
          <div className="mt-1 text-graphite">{[l.city, l.district ? `${l.district} район` : null, l.address].filter(Boolean).join(", ")}{l.complex ? ` · ЖК «${l.complex}»` : ""}</div>
        </div>
        <div className="shrink-0 text-right">
          <div className="tabular text-3xl font-semibold">{fullPrice(l.price, l.currency)}</div>
          {l.currency !== "USD" && l.price_usd ? <div className="tabular text-sm text-graphite">≈ {money(l.price_usd, "USD")}</div> : null}
          {l.price_m2_usd ? <div className="tabular text-sm text-graphite">{money(l.price_m2_usd, "USD")} за м²</div> : null}
          {l.bargain ? <div className="mt-1"><Badge tone="success">Торг уместен</Badge></div> : null}
        </div>
      </div>

      {l.flags?.length ? (
        <div className="rounded-xl bg-warning-tint px-4 py-3 text-sm text-warning"><b>Автопроверка нашла:</b> {l.flags.map((f: string) => FLAGS[f] || f).join(", ")}</div>
      ) : null}

      <div className="grid grid-cols-[1fr_380px] gap-5">
        <div className="space-y-5">
          {/* Фото */}
          {photos.length ? (
            <div className={`grid gap-2 ${GRID[Math.min(photos.length, 5)]}`} style={{ height: 440 }}>
              {photos.slice(0, 5).map((m: any, i: number) => (
                <button key={m.id || i} onClick={() => setPhoto(i)} className={`relative overflow-hidden rounded-card bg-fog ${span(photos.length, i)}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.kind === "video" ? m.poster || m.url : m.url} alt="" className={`h-full w-full transition-transform duration-500 ease-[var(--ease-apple)] hover:scale-[1.03] ${m.kind === "plan" ? "object-contain" : "object-cover"}`} />
                  {m.kind === "plan" ? <span className="absolute left-2 top-2"><Badge>Планировка</Badge></span> : null}
                  {m.kind === "video" ? <span className="absolute left-2 top-2"><Badge tone="dark">Видео</Badge></span> : null}
                  {i === 4 && photos.length > 5 ? <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-[17px] font-semibold text-white">ещё {photos.length - 5}</span> : null}
                </button>
              ))}
            </div>
          ) : <Card className="p-10 text-center text-graphite">У объявления нет фото</Card>}

          <Section title="Об объекте">
            <div className="mb-4 flex flex-wrap gap-2">{facts.map((f) => <Badge key={f}>{f}</Badge>)}</div>
            <p className="whitespace-pre-line text-[15px] leading-6">{l.description || <span className="text-steel">Автор не добавил описание</span>}</p>
          </Section>

          <Section title="Характеристики">
            {l.attributes_list?.length ? (
              <div className="grid grid-cols-2 gap-x-8">
                {l.attributes_list.map((a: any) => (
                  <div key={a.label} className="flex justify-between gap-3 border-b border-hairline py-2.5 text-sm"><span className="text-graphite">{a.label}</span><span className="text-right font-medium">{a.value}</span></div>
                ))}
              </div>
            ) : <p className="text-sm text-steel">Характеристики не заполнены</p>}
          </Section>

          <Section title="Жалобы" extra={l.complaints_list.length ? <Link href="/complaints" className="text-sm text-ember-ink transition-opacity hover:opacity-75">Все жалобы ›</Link> : null}>
            {l.complaints_list.length ? (
              <div className="divide-y divide-hairline">
                {l.complaints_list.map((c: any) => (
                  <div key={c.id} className="flex items-start justify-between gap-4 py-3">
                    <div>
                      <div className="font-medium">{c.reason}</div>
                      {c.comment ? <div className="mt-0.5 text-sm text-graphite">«{c.comment}»</div> : null}
                      <div className="mt-1 text-xs text-pewter">{c.author} · {fmtDate(c.created_at)}{c.handled_by ? ` · рассмотрел ${c.handled_by}` : ""}</div>
                      {c.decision ? <div className="mt-1 text-sm">Решение: {c.decision}</div> : null}
                    </div>
                    <Status s={c.status} />
                  </div>
                ))}
              </div>
            ) : <p className="text-sm text-steel">На это объявление жалоб нет</p>}
          </Section>

          {l.reels?.length ? (
            <Section title="Reels с этим объектом">
              <div className="grid grid-cols-4 gap-4">
                {l.reels.map((r: any) => (
                  <a key={r.id} href={r.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-card bg-fog">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {r.poster ? <img src={r.poster} alt="" className="aspect-[9/16] w-full object-cover" /> : <div className="aspect-[9/16]" />}
                    <div className="p-2 text-xs"><Status s={r.status} /> <span className="text-graphite">{r.views} просмотров</span></div>
                  </a>
                ))}
              </div>
            </Section>
          ) : null}

          <Section title="История">
            {l.history.length ? (
              <div className="space-y-3">
                {l.history.map((h: any, i: number) => (
                  <div key={i} className="flex gap-3 text-sm">
                    <div className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${i === 0 ? "bg-ember" : "bg-mist"}`} />
                    <div>
                      <div><b>{h.actor}</b> — {ru(ACTIONS, h.action).toLowerCase()}</div>
                      <div className="text-xs text-pewter">{fmtDate(h.created_at)}{h.comment ? ` · ${h.comment}` : ""}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : <p className="text-sm text-steel">Событий пока нет</p>}
          </Section>
        </div>

        <div className="space-y-5">
          <Card className="p-5">
            <div className="grid grid-cols-2 gap-2">
              <Stat label="Просмотры" value={l.views ?? 0} />
              <Stat label="В избранном" value={l.favorites ?? 0} />
              <Stat label="Обращений" value={l.leads ?? 0} />
              <Stat label="Жалоб" value={l.complaints ?? 0} />
            </div>
            <div className="mt-4 space-y-1.5 text-sm">
              <div className="flex justify-between"><span className="text-graphite">Создано</span><span>{fmtDate(l.created_at)}</span></div>
              <div className="flex justify-between"><span className="text-graphite">Отправлено на проверку</span><span>{fmtDate(l.submitted_at)}</span></div>
              <div className="flex justify-between"><span className="text-graphite">Опубликовано</span><span>{fmtDate(l.published_at)}</span></div>
              {l.expires_at ? <div className="flex justify-between"><span className="text-graphite">Активно до</span><span>{fmtDate(l.expires_at, false)}</span></div> : null}
              {l.moderated_by ? <div className="flex justify-between"><span className="text-graphite">Проверил</span><span>{l.moderated_by}</span></div> : null}
            </div>
            {l.rejection_reason || l.rejection_comment ? (
              <div className="mt-3 rounded-xl bg-danger-tint px-4 py-3 text-sm text-danger">Причина отказа: {l.rejection_reason || ""} {l.rejection_comment}</div>
            ) : null}
            <div className="mt-4 flex gap-2">
              {l.status === "PUBLISHED" ? <Button variant="danger" className="flex-1" onClick={() => setModal("hide")}>Скрыть объявление</Button> : null}
              {["PAUSED", "ARCHIVED"].includes(l.status) ? <Button className="flex-1" onClick={() => setModal("restore")}>Вернуть в публикацию</Button> : null}
              {l.status === "PENDING" ? <Link href="/moderation" className="flex-1"><Button className="w-full">Перейти к модерации</Button></Link> : null}
            </div>
          </Card>

          <Card className="p-5">
            <div className="mb-3 text-sm font-semibold text-graphite">Автор</div>
            <Link href={`/users/${l.author.id}`} className="flex items-center gap-3 hover:text-ember-ink">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-ember-soft font-semibold text-ember-ink">{(l.author.name || "?")[0]}</div>
              <div>
                <div className="font-semibold">{l.author.name || "Без имени"}</div>
                <div className="text-sm text-graphite">{l.author.phone} · {l.author.type}</div>
              </div>
            </Link>
            {l.organization ? <Link href={`/organizations/${l.organization.id}`} className="mt-3 block rounded-card bg-fog px-3 py-2 text-sm hover:text-ember-ink">{l.organization.name} ›</Link> : null}
            <div className="mt-3 text-sm text-graphite">Всего объявлений: {l.author_listings} · отклонено: {l.author_rejected}</div>
          </Card>

          {l.lat && l.lng ? (
            <Card className="p-2">
              <TileMap height={260} points={pin} />
            </Card>
          ) : null}
        </div>
      </div>

      {photo !== null ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-carbon/90 backdrop-blur-sm animate-fade" onClick={() => setPhoto(null)}>
          <button className="absolute left-6 top-1/2 h-12 w-12 -translate-y-1/2 rounded-full bg-white/15 text-2xl text-white backdrop-blur-md transition-colors hover:bg-white/25" onClick={(e) => { e.stopPropagation(); setPhoto((photo - 1 + photos.length) % photos.length); }}>‹</button>
          {photos[photo].kind === "video" ? (
            <video src={photos[photo].url} controls autoPlay className="max-h-[88vh] max-w-[86vw] rounded-card" onClick={(e) => e.stopPropagation()} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photos[photo].url} alt="" className="max-h-[88vh] max-w-[86vw] rounded-card object-contain" onClick={(e) => e.stopPropagation()} />
          )}
          <button className="absolute right-6 top-1/2 h-12 w-12 -translate-y-1/2 rounded-full bg-white/15 text-2xl text-white backdrop-blur-md transition-colors hover:bg-white/25" onClick={(e) => { e.stopPropagation(); setPhoto((photo + 1) % photos.length); }}>›</button>
          <div className="absolute bottom-6 text-sm text-white/80">{photo + 1} из {photos.length}</div>
        </div>
      ) : null}

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal === "hide" ? "Скрыть объявление" : "Вернуть в публикацию"}
        footer={<><Button variant="secondary" onClick={() => setModal(null)}>Отмена</Button><Button variant={modal === "hide" ? "danger" : "primary"} loading={busy} disabled={modal === "hide" && !comment.trim()} onClick={doAction}>{modal === "hide" ? "Скрыть" : "Опубликовать"}</Button></>}>
        <ErrorBox error={error} />
        <Textarea label={modal === "hide" ? "Причина (увидит автор)" : "Комментарий (необязательно)"} value={comment} onChange={(e) => setComment(e.target.value)} />
      </Modal>
    </div>
  );
}
