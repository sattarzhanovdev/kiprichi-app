"use client";
import Link from "next/link";
import { useState } from "react";

import { TASK_KINDS, TaskModal } from "@/components/TaskModal";
import { Badge, Button, ErrorBox, PageHeader, Spinner, Table, Tabs, Td, toast } from "@/components/ui";
import { del, patch } from "@/lib/api";
import { fmtDate, usePaged } from "@/lib/hooks";

const KIND = Object.fromEntries(TASK_KINDS);

/** W-10: задачи — сегодня, просроченные, предстоящие, выполненные. */
export default function Tasks() {
  const [f, setF] = useState("today");
  const [open, setOpen] = useState(false);
  const q = usePaged<any>("/crm/tasks/", { filter: f });

  const toggle = async (t: any) => {
    await patch(`/crm/tasks/${t.id}/`, { done: !t.done });
    q.reload();
  };
  return (
    <div>
      <PageHeader title="Задачи" subtitle="Звонки, показы и встречи" actions={<Button onClick={() => setOpen(true)}>+ Задача</Button>} />
      <Tabs value={f} onChange={setF} items={[
        { key: "today", label: "Сегодня" }, { key: "overdue", label: "Просрочено" }, { key: "upcoming", label: "Предстоящие" }, { key: "done", label: "Выполненные" }, { key: "all", label: "Все" },
      ]} />
      <ErrorBox error={q.error} />
      {q.loading && !q.items.length ? <Spinner /> : (
        <Table head={["", "Задача", "Тип", "Срок", "Клиент", "Объект", ""]} empty={!q.items.length}>
          {q.items.map((t) => {
            const overdue = !t.done && t.due_at && new Date(t.due_at) < new Date();
            return (
              <tr key={t.id}>
                <Td className="w-10"><input type="checkbox" className="accent-[#ff5900]" checked={t.done} onChange={() => toggle(t)} /></Td>
                <Td><span className={t.done ? "text-steel line-through" : "font-medium"}>{t.title}</span>{t.comment ? <div className="text-xs text-pewter">{t.comment}</div> : null}</Td>
                <Td><Badge>{KIND[t.kind] || t.kind}</Badge></Td>
                <Td className={overdue ? "text-danger" : ""}>{fmtDate(t.due_at)}</Td>
                <Td>{t.lead ? <Link className="text-ember" href={`/leads/${t.lead}`}>{t.lead_name}</Link> : t.contact ? <Link className="text-ember" href={`/clients/${t.contact}`}>{t.contact_name}</Link> : "—"}</Td>
                <Td>{t.property ? <Link className="text-ember" href={`/objects/${t.property}`}>{t.property_title}</Link> : "—"}</Td>
                <Td className="w-10"><button className="text-steel hover:text-danger" title="Удалить" onClick={async () => { if (confirm("Удалить задачу?")) { await del(`/crm/tasks/${t.id}/`).catch((e) => toast(e.message)); q.reload(); } }}>×</button></Td>
              </tr>
            );
          })}
        </Table>
      )}
      {q.more ? <div className="mt-3 text-center"><Button variant="secondary" onClick={q.more}>Показать ещё</Button></div> : null}
      <TaskModal open={open} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); q.reload(); }} />
    </div>
  );
}
