"use client";
import { useState } from "react";

import { post } from "@/lib/api";

import { Button, Input, Modal, Select, Textarea, toast } from "./ui";

export const TASK_KINDS: [string, string][] = [["call", "Звонок"], ["viewing", "Показ"], ["meeting", "Встреча"], ["docs", "Документы"], ["other", "Другое"]];

function defaultDue() {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
}

/** R-24: новая задача с привязкой к лиду, клиенту или объекту. */
export function TaskModal({ open, onClose, onSaved, lead, contact, property }: { open: boolean; onClose: () => void; onSaved: () => void; lead?: string; contact?: string; property?: string }) {
  const [v, setV] = useState({ title: "", kind: "call", due: defaultDue(), comment: "" });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await post("/crm/tasks/", { title: v.title, kind: v.kind, due_at: new Date(v.due).toISOString(), comment: v.comment, lead, contact, property });
      toast("Задача добавлена");
      setV({ title: "", kind: "call", due: defaultDue(), comment: "" });
      onSaved();
    } catch (e: any) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Новая задача" footer={<><Button variant="secondary" onClick={onClose}>Отмена</Button><Button loading={busy} disabled={!v.title} onClick={save}>Добавить</Button></>}>
      <div className="space-y-3">
        <Input label="Что сделать" placeholder="Позвонить и договориться о показе" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Тип" value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value })} options={TASK_KINDS} />
          <Input label="Когда" type="datetime-local" value={v.due} onChange={(e) => setV({ ...v, due: e.target.value })} />
        </div>
        <Textarea label="Комментарий" value={v.comment} onChange={(e) => setV({ ...v, comment: e.target.value })} />
      </div>
    </Modal>
  );
}
