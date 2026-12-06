"use client";
import { Fragment, useState } from "react";

import { Button, PageHeader, Select, Spinner, Table, Td } from "@/components/ui";
import { fmtDate, usePaged } from "@/lib/hooks";
import { ACTIONS, changes, ENTITIES, ru } from "@/lib/ru";

/** A-15: неизменяемый журнал аудита платформы. */
export default function Audit() {
  const [action, setAction] = useState("");
  const [entity, setEntity] = useState("");
  const list = usePaged<any>("/audit/", { action, entity_type: entity });
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div>
      <PageHeader title="Журнал действий" subtitle="Кто и что сделал на платформе: модерация, деньги, бонусы, просмотр личных данных. Записи нельзя изменить." />
      <div className="mb-4 flex gap-3">
        <div className="w-80"><Select value={action} onChange={(e) => setAction(e.target.value)} options={[["", "Все действия"], ...Object.entries(ACTIONS)]} /></div>
        <div className="w-60"><Select value={entity} onChange={(e) => setEntity(e.target.value)} options={[["", "Все разделы"], ...Object.entries(ENTITIES)]} /></div>
      </div>
      {list.loading && !list.items.length ? <Spinner /> : (
        <Table head={["Когда", "Кто", "Действие", "Раздел", "Комментарий", "IP-адрес", ""]} empty={!list.items.length}>
          {list.items.map((e) => (
            <Fragment key={e.id}>
              <tr>
                <Td className="whitespace-nowrap">{fmtDate(e.created_at)}</Td>
                <Td>{e.actor}</Td>
                <Td>{ru(ACTIONS, e.action)}</Td>
                <Td>{ru(ENTITIES, e.entity_type)}</Td>
                <Td className="max-w-xs">{e.comment}</Td>
                <Td className="text-xs">{e.ip}</Td>
                <Td>{e.before || e.after ? <Button size="sm" variant="ghost" onClick={() => setOpen(open === e.id ? null : e.id)}>{open === e.id ? "Скрыть" : "Что изменилось"}</Button> : null}</Td>
              </tr>
              {open === e.id ? (
                <tr><Td className="bg-fog" /><td colSpan={6} className="bg-fog px-4 py-3"><div className="space-y-1 text-sm">{changes(e.before, e.after).map((c) => <div key={c.field}><span className="text-graphite">{c.field}:</span> {c.from} → <b>{c.to}</b></div>)}</div></td></tr>
              ) : null}
            </Fragment>
          ))}
        </Table>
      )}
      {list.more ? <Button variant="secondary" className="mt-4" onClick={list.more}>Показать ещё</Button> : null}
    </div>
  );
}
