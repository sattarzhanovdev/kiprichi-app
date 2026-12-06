"use client";
import { useState } from "react";

import { idem, post } from "@/lib/api";
import { STAGES, useApi } from "@/lib/hooks";

import { Button, Input, Modal, Select, Textarea, toast } from "./ui";

/** R-25: ручная фиксация обращения. */
export function NewLeadModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (lead: any) => void }) {
  const [v, setV] = useState({ name: "", phone: "", property: "", legal_basis: "CONSENT_VERBAL", comment: "", summary: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const props = useApi<any>(open ? "/properties/" : null, { cabinet: "b2b", page_size: 50 });
  const save = async () => {
    setBusy(true);
    setErr("");
    try {
      const lead = await post("/crm/leads/", { ...v, property: v.property || undefined, source: "MANUAL" }, { headers: idem() });
      toast("Обращение зафиксировано");
      onSaved(lead);
      setV({ name: "", phone: "", property: "", legal_basis: "CONSENT_VERBAL", comment: "", summary: "" });
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Новое обращение" footer={<><Button variant="secondary" onClick={onClose}>Отмена</Button><Button loading={busy} onClick={save} disabled={!v.name || !v.phone}>Сохранить</Button></>}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Input label="Имя клиента" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
          <Input label="Телефон" placeholder="+996 700 000 000" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} />
        </div>
        <Input label="Что ищет" placeholder="2-комн. в Октябрьском до $80 000" value={v.summary} onChange={(e) => setV({ ...v, summary: e.target.value })} />
        <Select label="Объект" value={v.property} onChange={(e) => setV({ ...v, property: e.target.value })}
          options={[["", "Без объекта"], ...((props.data?.results || []).map((p: any) => [p.id, [p.title || p.category_name, p.address].filter(Boolean).join(" · ")]) as [string, string][])]} />
        <Select label="Основание обработки данных" value={v.legal_basis} onChange={(e) => setV({ ...v, legal_basis: e.target.value })}
          options={[["CONSENT_VERBAL", "Устное согласие клиента"], ["CONTRACT", "Договор с клиентом"]]} />
        <Textarea label="Комментарий" value={v.comment} onChange={(e) => setV({ ...v, comment: e.target.value })} />
        {err ? <p className="text-sm text-danger">{err}</p> : null}
      </div>
    </Modal>
  );
}

/** Смена этапа: для «Сделка» — сумма, для «Проигран» — причина. */
export function StageModal({ lead, stage, onClose, onDone }: { lead: any; stage: string | null; onClose: () => void; onDone: () => void }) {
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  if (!stage) return null;
  const go = async () => {
    setBusy(true);
    try {
      await post(`/crm/leads/${lead.id}/stage/`, { stage, deal_amount: amount || undefined, lost_reason: reason || undefined });
      onDone();
    } catch (e: any) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title={`${lead.contact?.name}: ${STAGES[stage]}`} footer={<><Button variant="secondary" onClick={onClose}>Отмена</Button><Button loading={busy} onClick={go} disabled={stage === "LOST" && !reason}>Перевести</Button></>}>
      {stage === "WON" ? <Input label="Сумма сделки, $" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} /> : null}
      {stage === "LOST" ? <Select label="Причина" value={reason} onChange={(e) => setReason(e.target.value)}
        options={[["", "Выберите причину"], ["Не дозвонились", "Не дозвонились"], ["Купил у других", "Купил у других"], ["Передумал", "Передумал"], ["Не подошла цена", "Не подошла цена"], ["Другое", "Другое"]]} /> : null}
      {stage !== "WON" && stage !== "LOST" ? <p className="text-sm text-graphite">Перевести лид на этап «{STAGES[stage]}»?</p> : null}
    </Modal>
  );
}
