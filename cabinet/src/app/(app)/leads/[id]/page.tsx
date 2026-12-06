"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";

import { StageModal } from "@/components/LeadForms";
import { TaskModal } from "@/components/TaskModal";
import { Avatar, Button, Card, ErrorBox, Field, PageHeader, Select, Spinner, Textarea, toast } from "@/components/ui";
import { patch, post } from "@/lib/api";
import { SOURCE_TAG, STAGE_KEYS, STAGES, fmtDate, price, useApi } from "@/lib/hooks";

const ACT: Record<string, string> = { call: "Звонок", message: "Сообщение", meeting: "Встреча", note: "Заметка", stage_change: "Смена этапа", task_done: "Задача выполнена" };

/** W-09: карточка лида — этапы, история контактов, задачи. */
export default function LeadPage() {
  const { id } = useParams<{ id: string }>();
  const q = useApi<any>(`/crm/leads/${id}/`);
  const [stage, setStage] = useState<string | null>(null);
  const [kind, setKind] = useState("call");
  const [text, setText] = useState("");
  const [task, setTask] = useState(false);
  const l = q.data;
  if (!l) return q.error ? <ErrorBox error={q.error} /> : <Spinner />;

  const addActivity = async () => {
    try {
      await post(`/crm/leads/${id}/activities/`, { kind, text });
      setText("");
      q.reload();
    } catch (e: any) {
      toast(e.message);
    }
  };

  return (
    <div>
      <PageHeader title={l.contact.name} subtitle={`Лид · ${SOURCE_TAG[l.source] || l.source_label} · ${fmtDate(l.created_at)}`}
        actions={<a href={`tel:${l.contact.phone}`} className="inline-flex h-9 items-center rounded-lg bg-ember px-4 text-sm font-semibold text-white">Позвонить {l.contact.phone}</a>} />
      <div className="mb-4 flex flex-wrap gap-1 rounded-xl border border-[#e3e6ec] bg-white p-1">
        {STAGE_KEYS.map((s, i) => {
          const passed = STAGE_KEYS.indexOf(l.stage) >= i && l.stage !== "LOST";
          return (
            <button key={s} disabled={s === l.stage} onClick={() => setStage(s)}
              className={`h-9 flex-1 rounded-lg px-3 text-[13px] font-medium ${s === l.stage ? (s === "LOST" ? "bg-danger text-white" : "bg-ember text-white") : passed ? "bg-ember-tint text-ember" : "text-graphite hover:bg-fog"}`}>
              {STAGES[s]}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-3 gap-4">
        <div className="col-span-2 space-y-4">
          <Card>
            <h2 className="mb-3 font-semibold">История</h2>
            <div className="mb-4 rounded-lg border border-[#e3e6ec] p-3">
              <div className="mb-2 flex gap-2">
                <Select value={kind} onChange={(e) => setKind(e.target.value)} options={[["call", "Звонок"], ["message", "Сообщение"], ["meeting", "Встреча"], ["note", "Заметка"]]} className="!w-40" />
              </div>
              <Textarea placeholder="Итог звонка, договорённости…" value={text} onChange={(e) => setText(e.target.value)} className="!min-h-16" />
              <div className="mt-2 flex justify-end"><Button size="sm" onClick={addActivity} disabled={!text && kind === "note"}>Добавить</Button></div>
            </div>
            {l.activities.length ? l.activities.map((a: any) => (
              <div key={a.id} className="flex gap-3 border-t border-[#eef0f3] py-2.5 text-sm">
                <div className="w-32 shrink-0 text-xs text-pewter">{fmtDate(a.created_at)}</div>
                <div className="min-w-0 flex-1">
                  <span className="font-medium">{ACT[a.kind] || a.kind}</span>
                  {a.payload?.from ? <span className="text-graphite"> · {STAGES[a.payload.from] || a.payload.from} → {STAGES[a.payload.to] || a.payload.to}</span> : null}
                  {a.payload?.text ? <div className="text-graphite">{a.payload.text}</div> : null}
                </div>
                <div className="shrink-0 text-xs text-pewter">{a.actor_name}</div>
              </div>
            )) : <p className="text-sm text-graphite">Пока ничего не записано</p>}
          </Card>
        </div>
        <div className="space-y-4">
          <Card>
            <div className="mb-2 flex items-center gap-3">
              <Avatar name={l.contact.name} />
              <div><div className="font-semibold">{l.contact.name}</div><div className="text-sm text-graphite">{l.contact.phone}</div></div>
            </div>
            <Field label="Ответственный">{l.responsible_name || "—"}</Field>
            <Field label="Что ищет">{l.summary || "—"}</Field>
            {l.deal_amount ? <Field label="Сумма сделки">{price(l.deal_amount)}</Field> : null}
            {l.lost_reason ? <Field label="Причина отказа">{l.lost_reason}</Field> : null}
            <Link href={`/clients/${l.contact.id}`} className="mt-2 inline-block text-sm text-ember">Карточка клиента →</Link>
          </Card>
          {l.listing_card || l.property_title ? (
            <Card>
              <div className="text-[13px] text-graphite">Объект</div>
              <div className="mt-1 font-medium">{l.listing_card?.title || l.property_title}</div>
              {l.listing_card?.price ? <div className="tabular text-sm">{price(l.listing_card.price, l.listing_card.currency)}</div> : null}
              {l.property ? <Link href={`/objects/${l.property}`} className="mt-1 inline-block text-sm text-ember">Открыть объект →</Link> : null}
            </Card>
          ) : null}
          <Card>
            <div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">Задачи</h2><Button size="sm" variant="secondary" onClick={() => setTask(true)}>+ Задача</Button></div>
            {l.tasks.length ? l.tasks.map((t: any) => (
              <label key={t.id} className="flex items-start gap-2 py-1.5 text-sm">
                <input type="checkbox" className="mt-1 accent-[#ff5900]" checked={t.done} onChange={async () => { await patch(`/crm/tasks/${t.id}/`, { done: !t.done }); q.reload(); }} />
                <span><span className={t.done ? "text-steel line-through" : ""}>{t.title}</span><br /><span className="text-xs text-pewter">{fmtDate(t.due_at)}</span></span>
              </label>
            )) : <p className="text-sm text-graphite">Задач нет</p>}
          </Card>
          {l.comment ? <Card><div className="text-[13px] text-graphite">Комментарий</div><p className="mt-1 text-sm">{l.comment}</p></Card> : null}
        </div>
      </div>
      <StageModal lead={l} stage={stage} onClose={() => setStage(null)} onDone={() => { setStage(null); q.reload(); }} />
      <TaskModal open={task} lead={l.id} onClose={() => setTask(false)} onSaved={() => { setTask(false); q.reload(); }} />
    </div>
  );
}
