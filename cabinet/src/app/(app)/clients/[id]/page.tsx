"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";

import { ClientModal } from "@/components/ClientModal";
import { OfferModal } from "@/components/OfferModal";
import { useCab } from "@/components/Shell";
import { TaskModal } from "@/components/TaskModal";
import { Avatar, Badge, Button, Card, ErrorBox, Field, Modal, PageHeader, Select, Spinner, toast } from "@/components/ui";
import { post } from "@/lib/api";
import { ORG_ROLE, STAGES, fmtDate, price, useApi } from "@/lib/hooks";

/** W-07: карточка клиента — запрос, сделки, история, подбор объектов, передача и продажа контакта. */
export default function ClientPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { isOrg } = useCab();
  const q = useApi<any>(`/crm/contacts/${id}/`);
  const match = useApi<any[]>(`/crm/contacts/${id}/match-properties/`);
  const team = useApi<any[]>(isOrg ? "/crm/team/" : null);
  const cats = useApi<any[]>("/dictionaries/categories/");
  const [edit, setEdit] = useState(false);
  const [task, setTask] = useState(false);
  const [mode, setMode] = useState<"MARKET" | "DIRECT" | null>(null);
  const [reassign, setReassign] = useState(false);
  const [target, setTarget] = useState("");
  const [consentBusy, setConsentBusy] = useState(false);
  const c = q.data;
  if (!c) return q.error ? <ErrorBox error={q.error} /> : <Spinner />;
  const r = c.request || {};
  const catName = cats.data?.find((x) => x.code === r.category)?.name;

  const askConsent = async () => {
    setConsentBusy(true);
    try {
      const res = await post(`/crm/contacts/${id}/transfer-consent/`);
      if (res.status === "APPROVED") toast("Согласие уже есть");
      else if (res.url) {
        await navigator.clipboard?.writeText(res.url).catch(() => undefined);
        toast("SMS не ушло — ссылка на согласие скопирована, отправьте её клиенту сами");
      } else toast("Клиенту отправлена просьба о согласии");
    } catch (e: any) {
      toast(e.message);
    } finally {
      setConsentBusy(false);
    }
  };
  const doReassign = async () => {
    try {
      await post(`/crm/contacts/${id}/reassign/`, { account_id: target });
      toast("Клиент передан коллеге");
      setReassign(false);
      q.reload();
    } catch (e: any) {
      toast(e.message);
    }
  };

  return (
    <div>
      <PageHeader title={c.name} subtitle={`Клиент · добавлен ${fmtDate(c.created_at, false)}`} actions={<>
        <Button variant="secondary" onClick={() => setEdit(true)}>Изменить</Button>
        {isOrg ? <Button variant="secondary" onClick={() => setReassign(true)}>Передать коллеге</Button> : null}
        <Button variant="secondary" onClick={() => setMode("DIRECT")}>Передать риелтору</Button>
        <Button onClick={() => setMode("MARKET")}>Продать на бирже</Button>
      </>} />
      <div className="grid grid-cols-3 gap-4">
        <div className="space-y-4">
          <Card>
            <div className="mb-2 flex items-center gap-3">
              <Avatar name={c.name} size={44} />
              <div><div className="font-semibold">{c.name}</div><a href={`tel:${c.phone}`} className="text-sm text-ember">{c.phone}</a></div>
            </div>
            <Field label="Ответственный">{c.responsible_name || "—"}</Field>
            <Field label="Основание">{{ CONSENT_VERBAL: "Устное согласие", CONTRACT: "Договор", CONSENT_APP: "Согласие в приложении" }[c.legal_basis as string] || c.legal_basis}</Field>
            {c.origin_name ? <Field label="Получен">с биржи от «{c.origin_name}»</Field> : null}
            {c.notes ? <Field label="Заметки">{c.notes}</Field> : null}
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[13px] text-graphite">Согласие на передачу контакта</div>
                <div className="mt-0.5 font-medium">{c.transfer_consent_at ? `Получено ${fmtDate(c.transfer_consent_at, false)}` : "Не получено"}</div>
              </div>
              {c.transfer_consent_at ? <Badge tone="success">Есть</Badge> : <Button size="sm" variant="secondary" loading={consentBusy} onClick={askConsent}>Запросить</Button>}
            </div>
            <p className="mt-2 text-xs leading-5 text-pewter">С согласием контакт уходит покупателю сразу после оплаты. Без него клиенту придёт SMS со ссылкой, и номер передадут только после его «Разрешаю».</p>
          </Card>
          <Card>
            <h2 className="mb-1 font-semibold">Что ищет</h2>
            <Field label="Цель">{r.deal === "RENT" ? "Снять" : r.deal === "SALE" ? "Купить" : "—"}</Field>
            <Field label="Тип">{catName || "—"}</Field>
            <Field label="Комнат">{r.rooms || "—"}</Field>
            <Field label="Бюджет до">{r.budget_max ? price(r.budget_max) : "—"}</Field>
            <Field label="Площадь от">{r.area_min ? `${r.area_min} м²` : "—"}</Field>
          </Card>
        </div>
        <div className="col-span-2 space-y-4">
          <Card>
            <div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">Сделки</h2></div>
            {c.leads.length ? c.leads.map((l: any) => (
              <Link key={l.id} href={`/leads/${l.id}`} className="flex items-center gap-3 border-t border-[#eef0f3] py-2 text-sm first:border-0 hover:bg-[#fafbfc]">
                <span className="flex-1 truncate">{l.summary || l.listing_title || l.property_title || "Без описания"}</span>
                <Badge tone={l.stage === "WON" ? "success" : l.stage === "LOST" ? "danger" : "ember"}>{STAGES[l.stage]}</Badge>
                <span className="w-28 text-right text-xs text-pewter">{fmtDate(l.created_at, false)}</span>
              </Link>
            )) : <p className="text-sm text-graphite">Сделок пока нет</p>}
          </Card>
          <Card>
            <div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">Задачи</h2><Button size="sm" variant="secondary" onClick={() => setTask(true)}>+ Задача</Button></div>
            {c.tasks.length ? c.tasks.map((t: any) => (
              <div key={t.id} className="flex justify-between border-t border-[#eef0f3] py-2 text-sm first:border-0">
                <span className={t.done ? "text-steel line-through" : ""}>{t.title}</span><span className="text-xs text-pewter">{fmtDate(t.due_at)}</span>
              </div>
            )) : <p className="text-sm text-graphite">Задач нет</p>}
          </Card>
          <Card>
            <h2 className="mb-2 font-semibold">Подходящие объекты в каталоге</h2>
            {match.data?.length ? (
              <div className="grid grid-cols-2 gap-2">
                {match.data.slice(0, 8).map((m: any) => (
                  <div key={m.id} className="flex gap-3 rounded-lg border border-[#eef0f3] p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {m.cover || m.photos?.[0] ? <img src={m.cover || m.photos[0]} alt="" className="h-14 w-20 rounded object-cover" /> : <div className="h-14 w-20 rounded bg-fog" />}
                    <div className="min-w-0"><div className="tabular text-sm font-semibold">{price(m.price, m.currency)}</div><div className="truncate text-xs text-graphite">{m.title}</div><div className="truncate text-xs text-pewter">{m.address}</div></div>
                  </div>
                ))}
              </div>
            ) : <p className="text-sm text-graphite">Под этот запрос пока ничего нет</p>}
          </Card>
          <Card>
            <h2 className="mb-2 font-semibold">История</h2>
            {c.activities.length ? c.activities.map((a: any) => (
              <div key={a.id} className="flex gap-3 border-t border-[#eef0f3] py-2 text-sm first:border-0">
                <div className="w-32 shrink-0 text-xs text-pewter">{fmtDate(a.created_at)}</div>
                <div className="flex-1">{a.payload?.text || (a.kind === "stage_change" ? `Этап: ${STAGES[a.payload?.to] || a.payload?.to}` : a.kind)}</div>
                <div className="text-xs text-pewter">{a.actor_name}</div>
              </div>
            )) : <p className="text-sm text-graphite">Пусто</p>}
          </Card>
        </div>
      </div>
      <ClientModal open={edit} client={c} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); q.reload(); match.reload(); }} />
      <TaskModal open={task} contact={c.id} onClose={() => setTask(false)} onSaved={() => { setTask(false); q.reload(); }} />
      <OfferModal contacts={[c]} mode={mode} onClose={() => setMode(null)} onDone={(o) => { setMode(null); router.push(`/exchange/offers/${o.id}`); }} />
      <Modal open={reassign} onClose={() => setReassign(false)} title="Передать коллеге" footer={<><Button variant="secondary" onClick={() => setReassign(false)}>Отмена</Button><Button disabled={!target} onClick={doReassign}>Передать</Button></>}>
        <p className="mb-3 text-sm text-graphite">Клиент остаётся в базе организации, меняется ответственный — согласие клиента не нужно. Открытые сделки тоже перейдут коллеге.</p>
        <Select value={target} onChange={(e) => setTarget(e.target.value)} options={[["", "Выберите сотрудника"], ...((team.data || []).filter((m) => m.status !== "DEACTIVATED" && m.id !== c.responsible).map((m) => [m.id, `${m.name} · ${ORG_ROLE[m.role] || m.role}`]) as [string, string][])]} />
      </Modal>
    </div>
  );
}
