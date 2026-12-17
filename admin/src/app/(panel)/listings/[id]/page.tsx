"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";

import { Avatar, BackButton, Fact, Group, Note, num, PhotoChip, Reels, Row, Section, Stat, Tag } from "@/components/Detail";
import { Icon } from "@/components/Icons";
import { fullPrice } from "@/components/ListingBits";
import { TileMap } from "@/components/TileMap";
import { Button, ErrorBox, Modal, Spinner, STATUS_LABEL, Status, Textarea, toast } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDate, money, useApi } from "@/lib/hooks";
import { ACTIONS, plural, ru } from "@/lib/ru";

const FLAGS: Record<string, string> = {
  phone_in_text: "Телефон в тексте", link_in_text: "Ссылка в тексте", stop_words: "Запрещённые слова",
  price_anomaly: "Необычная цена для района", no_photos: "Нет фото",
};

const GRID: Record<number, string> = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3 grid-rows-2", 4: "grid-cols-4 grid-rows-2", 5: "grid-cols-4 grid-rows-2" };
const span = (n: number, i: number) => (n >= 3 && i === 0 ? "col-span-2 row-span-2" : n === 4 && i === 1 ? "col-span-2" : "");

/** Полная карточка объявления для админа: фото, описание, параметры, автор, жалобы, Reels, история. */
export default function ListingPage() {
  const { id } = useParams<{ id: string }>();
  const q = useApi<any>(`/listings/${id}/`);
  const [photo, setPhoto] = useState<number | null>(null);
  const [modal, setModal] = useState<null | "hide" | "restore">(null);
  const [comment, setComment] = useState("");
  const [full, setFull] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<any>(null);
  const pin = useMemo(() => (q.data?.lat && q.data?.lng ? [{ id: q.data.id, lat: q.data.lat, lng: q.data.lng, label: q.data.location_approximate ? "Примерно здесь" : "Здесь" }] : []), [q.data]);
  if (q.loading && !q.data) return <Spinner />;
  if (!q.data) return <ErrorBox error={q.error} />;
  const l = q.data;
  const photos = (l.media || []).filter((m: any) => m.url);
  const video = photos.findIndex((m: any) => m.kind === "video");
  const place = [l.complex ? `ЖК «${l.complex}»` : null, l.city, l.district ? `${l.district} р-н` : null, l.address].filter(Boolean).join(", ");
  const facts = [l.rooms ? `${l.rooms}-комн.` : null, l.area ? `${Number(l.area).toLocaleString("ru-RU")} м²` : null,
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
    <div className="space-y-8 pb-10">
      <div>
        <div className="mb-4 flex items-center justify-between gap-4">
          <BackButton />
          <div className="flex items-center gap-2">
            {l.status === "PUBLISHED" ? <Button variant="danger" onClick={() => setModal("hide")}>Скрыть объявление</Button> : null}
            {["PAUSED", "ARCHIVED"].includes(l.status) ? <Button onClick={() => setModal("restore")}>Вернуть в публикацию</Button> : null}
            {l.status === "PENDING" ? <Link href="/moderation"><Button>Перейти к модерации</Button></Link> : null}
          </div>
        </div>
        {photos.length ? (
          <div className="relative overflow-hidden rounded-[28px]">
            <div className={`grid h-[460px] gap-1.5 ${GRID[Math.min(photos.length, 5)]}`}>
              {photos.slice(0, 5).map((m: any, i: number) => (
                <button key={m.id || i} onClick={() => setPhoto(i)} aria-label="Открыть фото" className={`relative min-h-0 overflow-hidden bg-track ${span(photos.length, i)}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.kind === "video" ? m.poster || m.url : m.url} alt="" className={`h-full w-full transition-transform duration-500 ease-[var(--ease-apple)] hover:scale-[1.02] ${m.kind === "plan" ? "object-contain" : "object-cover"}`} />
                  {m.kind === "plan" ? <span className="absolute bottom-3 left-3"><PhotoChip>Планировка</PhotoChip></span> : null}
                  {i === 4 && photos.length > 5 ? <span className="absolute inset-0 flex items-center justify-center bg-black/45 font-display text-xl font-medium text-white">ещё {photos.length - 5}</span> : null}
                </button>
              ))}
            </div>
            <div className="pointer-events-none absolute left-4 top-4 flex gap-1.5">
              <PhotoChip status={l.status}>{STATUS_LABEL[l.status] || l.status}</PhotoChip><PhotoChip>{l.deal_type_name}</PhotoChip>
            </div>
            {video >= 0 ? (
              <button onClick={() => setPhoto(video)} className="absolute bottom-4 left-4 flex h-10 items-center gap-2 rounded-full bg-carbon/60 px-4 text-sm font-medium text-paper backdrop-blur-sm transition-colors hover:bg-carbon/80">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M6 3.5v17l14-8.500z" /></svg>Посмотреть обзор
              </button>
            ) : null}
          </div>
        ) : (
          <div className="relative flex h-52 items-center justify-center rounded-[28px] bg-track text-pewter">
            <div className="absolute left-4 top-4"><PhotoChip status={l.status}>{STATUS_LABEL[l.status] || l.status}</PhotoChip></div>У объявления нет фото
          </div>
        )}
      </div>

      {l.flags?.length ? (
        <div className="rounded-[18px] bg-warning-tint px-5 py-4 text-[15px] text-warning"><b>Автопроверка нашла:</b> {l.flags.map((f: string) => FLAGS[f] || f).join(", ")}</div>
      ) : null}
      {l.rejection_reason || l.rejection_comment ? (
        <div className="rounded-[18px] bg-danger-tint px-5 py-4 text-[15px] text-danger">Причина отказа: {[l.rejection_reason, l.rejection_comment].filter(Boolean).join(". ")}</div>
      ) : null}

      <div className="grid items-start gap-x-10 gap-y-9 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-10">
          <div>
            <div className="flex items-center gap-1.5 text-[15px] text-pewter"><Icon name="pin" size={16} className="shrink-0" />{place || "Адрес не указан"}</div>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="tabular font-display text-[34px] font-semibold leading-10">{fullPrice(l.price, l.currency)}</span>
              {facts.length ? <span className="text-[17px] text-graphite">{facts.join(" · ")}</span> : null}
            </div>
            <div className="tabular mt-0.5 text-[15px] text-pewter">
              {[l.currency !== "USD" && l.price_usd ? `≈ ${money(l.price_usd, "USD")}` : null, l.price_m2_usd ? `${money(l.price_m2_usd, "USD")} за м²` : null].filter(Boolean).join(" · ")}
            </div>
            <h1 className="mt-5 font-display text-[22px] font-medium leading-7 tracking-normal">{l.title || "Без названия"}</h1>
            <p className={`mt-2 max-w-[72ch] whitespace-pre-line text-[15px] leading-6 text-graphite ${full ? "" : "line-clamp-5"}`}>{l.description || "Автор не добавил описание"}</p>
            {l.description?.length > 420 ? <button onClick={() => setFull(!full)} className="mt-3 h-9 rounded-full bg-track px-4 text-sm font-medium text-graphite transition-colors hover:bg-line-soft hover:text-ink">{full ? "Свернуть" : "Читать полностью"}</button> : null}
            <div className="mt-5 flex flex-wrap gap-2">
              <Tag tone="blue">{l.author.type}</Tag>
              <Tag>{l.category_name}</Tag>
              {l.is_verified ? <Tag tone="ember">Проверенный автор</Tag> : null}
              {l.bargain ? <Tag tone="success">Торг уместен</Tag> : null}
              {l.complaints ? <Tag tone="danger">{l.complaints} {plural(l.complaints, ["жалоба", "жалобы", "жалоб"])}</Tag> : null}
            </div>
          </div>

          {l.lat && l.lng ? (
            <Section title="На карте">
              <div className="overflow-hidden rounded-[18px]"><TileMap height={320} points={pin} /></div>
              {l.location_approximate ? <p className="mt-2 text-sm text-pewter">Автор указал примерное расположение</p> : null}
            </Section>
          ) : null}

          <Section title="Общая информация">
            {l.attributes_list?.length ? (
              <Group>{l.attributes_list.map((a: any) => <Fact key={a.label} label={a.label} value={a.value} />)}</Group>
            ) : <Note>Характеристики не заполнены</Note>}
          </Section>

          <Reels items={l.reels || []} title="Видеообзоры объекта" />

          <Section title="Жалобы" count={l.complaints_list.length} extra={l.complaints_list.length ? <Link href="/complaints" className="text-sm font-medium text-ember-ink">Все жалобы</Link> : null}>
            {l.complaints_list.length ? (
              <Group>
                {l.complaints_list.map((c: any) => (
                  <div key={c.id} className="flex items-start justify-between gap-4 px-5 py-4">
                    <div className="min-w-0">
                      <div className="text-[15px] font-medium">{c.reason}</div>
                      {c.comment ? <div className="mt-0.5 text-sm text-graphite">«{c.comment}»</div> : null}
                      <div className="mt-1 text-[13px] text-pewter">{c.author} · {fmtDate(c.created_at)}{c.handled_by ? ` · рассмотрел ${c.handled_by}` : ""}</div>
                      {c.decision ? <div className="mt-1 text-sm">Решение: {c.decision}</div> : null}
                    </div>
                    <Status s={c.status} />
                  </div>
                ))}
              </Group>
            ) : <Note>На это объявление никто не жаловался</Note>}
          </Section>
        </div>

        <aside className="min-w-0 space-y-8">
          <div className="space-y-3">
            <Link href={`/users/${l.author.id}`} className="flex items-center gap-4 rounded-[18px] bg-paper p-5 transition-colors hover:bg-[#faf8f5]">
              <Avatar photo={l.author.photo} name={l.author.name || "?"} size={64} radius={16} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-display text-lg font-medium">{l.author.name || "Без имени"}</div>
                <div className="tabular truncate text-sm text-pewter">{l.author.phone}</div>
                <div className="text-sm text-pewter">{l.author_listings} {plural(l.author_listings, ["объявление", "объявления", "объявлений"])}{l.author_rejected ? ` · отклонено ${l.author_rejected}` : ""}</div>
              </div>
              <Icon name="chevronRight" size={18} className="shrink-0 text-mist" />
            </Link>
            {l.organization ? <Group><Row icon="briefcase" title={l.organization.name} subtitle="Организация" href={`/organizations/${l.organization.id}`} /></Group> : null}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Stat value={num(l.views)} label={plural(l.views || 0, ["просмотр", "просмотра", "просмотров"])} />
            <Stat value={num(l.favorites)} label="в избранном" />
            <Stat value={num(l.leads)} label={plural(l.leads || 0, ["обращение", "обращения", "обращений"])} />
            <Stat value={num(l.complaints)} label={plural(l.complaints || 0, ["жалоба", "жалобы", "жалоб"])} />
          </div>
          <Section title="Сроки">
            <Group>
              <Fact label="Создано" value={fmtDate(l.created_at)} />
              <Fact label="На проверке с" value={fmtDate(l.submitted_at)} />
              <Fact label="Опубликовано" value={fmtDate(l.published_at)} />
              {l.expires_at ? <Fact label="Активно до" value={fmtDate(l.expires_at, false)} /> : null}
              {l.moderated_by ? <Fact label="Проверил" value={l.moderated_by} /> : null}
            </Group>
          </Section>
          <Section title="История">
            {l.history.length ? (
              <ol className="rounded-[18px] bg-paper px-5 py-4">
                {l.history.map((h: any, i: number) => (
                  <li key={i} className="relative flex gap-3.5 pb-4 last:pb-0">
                    {i < l.history.length - 1 ? <span className="absolute left-[4.5px] top-4 h-full w-px bg-line-soft" /> : null}
                    <span className={`relative mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${i === 0 ? "bg-ember" : "bg-mist"}`} />
                    <div className="min-w-0 text-[15px] leading-5">
                      <div>{ru(ACTIONS, h.action)}</div>
                      <div className="mt-0.5 text-[13px] text-pewter">{h.actor} · {fmtDate(h.created_at)}</div>
                      {h.comment ? <div className="mt-0.5 text-sm text-graphite">«{h.comment}»</div> : null}
                    </div>
                  </li>
                ))}
              </ol>
            ) : <Note>Событий пока нет</Note>}
          </Section>
        </aside>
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
