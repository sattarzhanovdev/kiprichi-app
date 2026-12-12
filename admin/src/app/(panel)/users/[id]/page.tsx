"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";

import { GiveBricks } from "@/components/GiveBricks";
import { Badge, Button, Card, ErrorBox, Modal, PageHeader, Spinner, Status, Table, Td, Textarea, toast } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDate, money, useApi } from "@/lib/hooks";

/** A-02: карточка пользователя — роли, объявления, заказы, бонусы; блокировка и ручная операция с кирпичами. */
export default function UserDetail() {
  const { id } = useParams<{ id: string }>();
  const u = useApi<any>(`/users/${id}/`);
  const [modal, setModal] = useState<null | "block" | "bonus">(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<any>(null);
  if (u.loading && !u.data) return <Spinner />;
  if (!u.data) return <ErrorBox error={u.error} />;
  const d = u.data;

  const blockToggle = async () => {
    try {
      await api(`/users/${id}/`, { method: "POST", body: { action: d.is_blocked ? "unblock" : "block", reason } });
      toast(d.is_blocked ? "Разблокирован" : "Заблокирован");
      setModal(null);
      setReason("");
      u.reload();
    } catch (e) {
      setError(e);
    }
  };

  return (
    <div>
      <PageHeader title={d.name || "Без имени"} subtitle={`${d.phone}${d.email ? ` · ${d.email}` : ""} · с ${fmtDate(d.date_joined, false)}`} actions={
        <>
          <Button onClick={() => setModal("bonus")}>Дать кирпичи</Button>
          <Button variant={d.is_blocked ? "secondary" : "danger"} onClick={() => { setError(null); setModal("block"); }}>{d.is_blocked ? "Разблокировать" : "Заблокировать"}</Button>
        </>
      } />
      {d.is_blocked ? <div className="mb-4 rounded-xl bg-danger-tint px-4 py-3 text-sm text-danger">Заблокирован: {d.blocked_reason}</div> : null}
      <div className="grid grid-cols-4 gap-4">
        <Card><div className="text-sm text-graphite">Баланс кирпичей</div><div className="tabular text-2xl font-semibold">{d.balance}</div></Card>
        <Card><div className="text-sm text-graphite">Город</div><div className="text-2xl font-semibold">{d.city || "—"}</div></Card>
        <Card><div className="text-sm text-graphite">Роли</div><div className="mt-1 flex flex-wrap gap-1">{d.roles.length ? d.roles.map((r: any) => <Status key={r.type} s={r.status} />) : "—"}</div></Card>
        <Card><div className="text-sm text-graphite">Организации</div><div className="mt-1 text-sm">{d.memberships.map((m: any) => `${m.organization} (${m.role})`).join(", ") || "—"}</div></Card>
      </div>
      <h2 className="mb-3 mt-8 text-[17px] font-semibold">Объявления</h2>
      <Table head={["Название", "Цена", "Статус"]} empty={!d.listings.length}>
        {d.listings.map((l: any) => <tr key={l.id}><Td>{l.title}</Td><Td className="tabular">{money(l.price, l.currency)}</Td><Td><Status s={l.status} /></Td></tr>)}
      </Table>
      <h2 className="mb-3 mt-8 text-[17px] font-semibold">Заказы</h2>
      <Table head={["Заказ", "Сумма", "Статус", "Дата"]} empty={!d.orders.length}>
        {d.orders.map((o: any) => <tr key={o.id}><Td><Link href={`/finance?q=${o.id}`} className="hover:underline">{o.title}</Link></Td><Td className="tabular">{money(o.amount)}</Td><Td><Status s={o.status} /></Td><Td>{fmtDate(o.created_at)}</Td></tr>)}
      </Table>
      <h2 className="mb-3 mt-8 text-[17px] font-semibold">Журнал кирпичей</h2>
      <Table head={["Операция", "Тип", "Сумма", "Дата"]} empty={!d.ledger.length}>
        {d.ledger.map((e: any, i: number) => <tr key={i}><Td>{e.title}</Td><Td><Badge>{e.kind}</Badge></Td><Td className={`tabular font-medium ${e.amount > 0 ? "text-success" : ""}`}>{e.amount > 0 ? "+" : ""}{e.amount}</Td><Td>{fmtDate(e.created_at)}</Td></tr>)}
      </Table>

      <Modal open={modal === "block"} onClose={() => setModal(null)} title={d.is_blocked ? "Разблокировать" : "Заблокировать пользователя"} footer={<Button variant={d.is_blocked ? "primary" : "danger"} onClick={blockToggle} disabled={!d.is_blocked && !reason}>Подтвердить</Button>}>
        <ErrorBox error={error} />
        {!d.is_blocked ? <><Textarea label="Причина (увидит пользователь)" value={reason} onChange={(e) => setReason(e.target.value)} /><p className="mt-2 text-xs text-pewter">Опубликованные объявления будут сняты с показа.</p></> : <p className="text-sm">Пользователь снова сможет входить и публиковать.</p>}
      </Modal>
      {modal === "bonus" ? <GiveBricks user={d} onClose={() => setModal(null)} onDone={u.reload} /> : null}
    </div>
  );
}
