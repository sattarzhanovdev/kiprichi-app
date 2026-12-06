"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";

import { TaskModal } from "@/components/TaskModal";
import { Badge, Button, Card, ErrorBox, Field, Input, Modal, PageHeader, Select, Spinner, Stat, Textarea, toast } from "@/components/ui";
import { patch, post } from "@/lib/api";
import { LISTING_STATUS, STAGES, fmtDate, price, useApi } from "@/lib/hooks";

/** W-05: карточка объекта — фото, публикация, статистика, лиды, внутренние поля. */
export default function ObjectPage() {
  const { id } = useParams<{ id: string }>();
  const p = useApi<any>(`/properties/${id}/`);
  const lst = p.data?.listing;
  const stats = useApi<any>(lst && lst.status === "PUBLISHED" ? `/listings/${lst.id}/stats/` : null, { period: 7 });
  const leads = useApi<any>("/crm/leads/", { property: id });
  const [edit, setEdit] = useState(false);
  const [task, setTask] = useState(false);
  const [photo, setPhoto] = useState(0);
  const d = p.data;
  if (!d) return p.error ? <ErrorBox error={p.error} /> : <Spinner />;
  const media = (d.media || []).filter((m: any) => m.kind !== "document" && m.url);
  const st = lst ? LISTING_STATUS[lst.status] || [lst.status, "neutral"] : null;

  const act = async (action: string, confirmText?: string) => {
    if (confirmText && !confirm(confirmText)) return;
    try {
      await post(`/listings/${lst.id}/${action}/`);
      toast("Готово");
      p.reload();
    } catch (e: any) {
      toast(e.message);
    }
  };

  return (
    <div>
      <PageHeader title={d.title || [d.category_name, d.attributes?.rooms ? `${d.attributes.rooms}-комн.` : null].filter(Boolean).join(", ") || "Объект"}
        subtitle={[d.city_name, d.district_name, d.address].filter(Boolean).join(", ")}
        actions={<>
          <Button variant="secondary" onClick={() => setTask(true)}>+ Задача</Button>
          <Button variant="secondary" onClick={() => setEdit(true)}>Изменить</Button>
          {lst?.status === "PUBLISHED" ? <Button variant="secondary" onClick={() => act("pause", "Снять объявление с публикации?")}>Снять</Button> : null}
          {lst?.status === "PAUSED" ? <Button onClick={() => act("resume")}>Возобновить</Button> : null}
          {lst && lst.status !== "ARCHIVED" ? <Button variant="danger" onClick={() => act("archive", "Отправить объявление в архив?")}>В архив</Button> : null}
        </>} />
      <div className="grid grid-cols-3 gap-4">
        <div className="col-span-2 space-y-4">
          <Card className="!p-3">
            {media.length ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`${media[photo]?.poster_url || media[photo]?.url}?preview=detail`} alt="" className="h-[380px] w-full rounded-lg bg-fog object-cover" />
                <div className="kp-scroll mt-2 flex gap-2 overflow-x-auto">
                  {media.map((m: any, i: number) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={m.id} src={`${m.poster_url || m.url}?preview=card`} alt="" onClick={() => setPhoto(i)} className={`h-16 w-24 shrink-0 cursor-pointer rounded object-cover ${i === photo ? "ring-2 ring-ember" : ""}`} />
                  ))}
                </div>
              </>
            ) : <div className="flex h-48 items-center justify-center text-sm text-graphite">Фото нет — добавьте их в приложении</div>}
          </Card>
          {stats.data ? (
            <div className="grid grid-cols-4 gap-3">
              <Stat label="Показы за 7 дней" value={stats.data.impressions ?? stats.data.current?.impressions ?? 0} />
              <Stat label="Просмотры" value={stats.data.views ?? stats.data.current?.views ?? 0} />
              <Stat label="В избранном" value={stats.data.favorites ?? stats.data.current?.favorites ?? 0} />
              <Stat label="Обращения" value={stats.data.contacts ?? stats.data.current?.contacts ?? 0} />
            </div>
          ) : null}
          <Card>
            <h2 className="mb-2 font-semibold">Описание</h2>
            <p className="whitespace-pre-line text-sm text-graphite">{d.description || "Описания нет"}</p>
          </Card>
          <Card>
            <h2 className="mb-2 font-semibold">Лиды по объекту</h2>
            {leads.data?.results?.length ? leads.data.results.map((l: any) => (
              <Link key={l.id} href={`/leads/${l.id}`} className="flex items-center gap-3 border-t border-[#eef0f3] py-2 text-sm first:border-0 hover:bg-[#fafbfc]">
                <span className="flex-1">{l.contact.name}</span><Badge tone="ember">{STAGES[l.stage]}</Badge><span className="w-28 text-right text-xs text-pewter">{fmtDate(l.created_at, false)}</span>
              </Link>
            )) : <p className="text-sm text-graphite">Лидов пока нет</p>}
          </Card>
        </div>
        <div className="space-y-4">
          <Card>
            <div className="tabular text-2xl font-semibold">{price(d.price, d.currency)}</div>
            <div className="mt-2 flex flex-wrap gap-1">{st ? <Badge tone={st[1]}>{st[0]}</Badge> : <Badge>Не опубликован</Badge>}{d.exclusive ? <Badge tone="ember">Эксклюзив</Badge> : null}{d.bargain ? <Badge>Торг</Badge> : null}</div>
            {lst?.rejection_comment ? <p className="mt-2 rounded-lg bg-danger-tint p-2 text-xs text-danger">Модератор: {lst.rejection_comment}</p> : null}
            {lst?.expires_at ? <p className="mt-2 text-xs text-pewter">Публикация до {fmtDate(lst.expires_at, false)}</p> : null}
          </Card>
          <Card>
            <h2 className="mb-1 font-semibold">Параметры</h2>
            <Field label="Сделка">{d.deal_type === "RENT" ? "Аренда" : d.deal_type === "DAILY" ? "Посуточно" : "Продажа"}</Field>
            <Field label="Тип">{d.category_name}</Field>
            {d.attributes?.rooms ? <Field label="Комнат">{d.attributes.rooms}</Field> : null}
            {d.attributes?.area_total ? <Field label="Площадь">{d.attributes.area_total} м²</Field> : null}
            {d.attributes?.floor ? <Field label="Этаж">{d.attributes.floor}{d.attributes.floors_total ? ` из ${d.attributes.floors_total}` : ""}</Field> : null}
          </Card>
          <Card>
            <div className="mb-1 flex items-center gap-2"><h2 className="font-semibold">Только для вас</h2><Badge>не публикуется</Badge></div>
            <Field label="Собственник">{d.owner_name || "—"}{d.owner_phone ? <div className="text-xs text-pewter">{d.owner_phone}</div> : null}</Field>
            <Field label="Комиссия">{d.commission || "—"}</Field>
            <Field label="Договор до">{d.contract_until ? fmtDate(d.contract_until, false) : "—"}</Field>
            <Field label="Заметки">{d.internal_notes || "—"}</Field>
            <Field label="Ответственный">{d.responsible_name || "—"}</Field>
          </Card>
        </div>
      </div>
      <EditObject open={edit} obj={d} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); p.reload(); }} />
      <TaskModal open={task} property={d.id} onClose={() => setTask(false)} onSaved={() => setTask(false)} />
    </div>
  );
}

function EditObject({ open, obj, onClose, onSaved }: { open: boolean; obj: any; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  if (open && !v) setV({ title: obj.title, price: obj.price ? String(Math.round(Number(obj.price))) : "", currency: obj.currency, bargain: obj.bargain, description: obj.description,
    owner_name: obj.owner_name, owner_phone: obj.owner_phone, commission: obj.commission, internal_notes: obj.internal_notes, exclusive: obj.exclusive });
  if (!open && v) setV(null);
  if (!v) return null;
  const save = async () => {
    setBusy(true);
    try {
      await patch(`/properties/${obj.id}/`, { ...v, price: v.price || null });
      toast(obj.listing?.status === "PUBLISHED" ? "Сохранено. Изменения в каталоге пройдут модерацию" : "Сохранено");
      onSaved();
    } catch (e: any) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} wide title="Изменить объект" footer={<><Button variant="secondary" onClick={onClose}>Отмена</Button><Button loading={busy} onClick={save}>Сохранить</Button></>}>
      <div className="grid grid-cols-3 gap-3">
        <div className="col-span-3"><Input label="Заголовок" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></div>
        <Input label="Цена" inputMode="numeric" value={v.price} onChange={(e) => setV({ ...v, price: e.target.value.replace(/\D/g, "") })} />
        <Select label="Валюта" value={v.currency} onChange={(e) => setV({ ...v, currency: e.target.value })} options={[["USD", "$"], ["KGS", "сом"]]} />
        <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" className="accent-[#ff5900]" checked={v.bargain} onChange={(e) => setV({ ...v, bargain: e.target.checked })} />Торг</label>
        <div className="col-span-3"><Textarea label="Описание" value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} className="!min-h-32" /></div>
        <Input label="Собственник" value={v.owner_name} onChange={(e) => setV({ ...v, owner_name: e.target.value })} />
        <Input label="Телефон собственника" value={v.owner_phone} onChange={(e) => setV({ ...v, owner_phone: e.target.value })} />
        <Input label="Комиссия" value={v.commission} onChange={(e) => setV({ ...v, commission: e.target.value })} />
        <div className="col-span-2"><Input label="Заметки" value={v.internal_notes} onChange={(e) => setV({ ...v, internal_notes: e.target.value })} /></div>
        <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" className="accent-[#ff5900]" checked={v.exclusive} onChange={(e) => setV({ ...v, exclusive: e.target.checked })} />Эксклюзив</label>
      </div>
    </Modal>
  );
}
