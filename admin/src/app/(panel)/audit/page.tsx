"use client";
import { Fragment, useState } from "react";

import { Button, PageHeader, Spinner, Table, Td } from "@/components/ui";
import { fmtDate, usePaged } from "@/lib/hooks";

/** A-15: неизменяемый журнал аудита платформы. */
export default function Audit() {
  const [action, setAction] = useState("");
  const [entity, setEntity] = useState("");
  const list = usePaged<any>("/audit/", { action, entity_type: entity });
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div>
      <PageHeader title="Аудит" subtitle="Модерация, деньги, бонусы, доступ к ПД и права — записи нельзя изменить" />
      <div className="mb-4 flex gap-3">
        <input value={action} onChange={(e) => setAction(e.target.value)} placeholder="Действие (listing.approve…)" className="h-10 w-72 rounded-card bg-fog px-3 text-sm outline-none" />
        <input value={entity} onChange={(e) => setEntity(e.target.value)} placeholder="Сущность (Listing, Order…)" className="h-10 w-60 rounded-card bg-fog px-3 text-sm outline-none" />
      </div>
      {list.loading && !list.items.length ? <Spinner /> : (
        <Table head={["Когда", "Кто", "Действие", "Объект", "Комментарий", "IP", ""]} empty={!list.items.length}>
          {list.items.map((e) => (
            <Fragment key={e.id}>
              <tr>
                <Td className="whitespace-nowrap">{fmtDate(e.created_at)}</Td>
                <Td>{e.actor}</Td>
                <Td><code className="text-xs">{e.action}</code></Td>
                <Td><div>{e.entity_type}</div><div className="font-mono text-xs text-pewter">{String(e.entity_id).slice(0, 8)}</div></Td>
                <Td className="max-w-xs">{e.comment}</Td>
                <Td className="text-xs">{e.ip}</Td>
                <Td>{e.before || e.after ? <Button size="sm" variant="ghost" onClick={() => setOpen(open === e.id ? null : e.id)}>Diff</Button> : null}</Td>
              </tr>
              {open === e.id ? (
                <tr><Td className="bg-fog" /><td colSpan={6} className="bg-fog px-4 py-3"><pre className="text-xs">до: {JSON.stringify(e.before, null, 1)}{"\n"}после: {JSON.stringify(e.after, null, 1)}</pre></td></tr>
              ) : null}
            </Fragment>
          ))}
        </Table>
      )}
      {list.more ? <Button variant="secondary" className="mt-4" onClick={list.more}>Показать ещё</Button> : null}
    </div>
  );
}
