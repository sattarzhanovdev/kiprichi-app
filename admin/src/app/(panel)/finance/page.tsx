"use client";
import { humanize } from "@/lib/ru";
import { useEffect, useState } from "react";

import { Badge, Button, ErrorBox, Input, Modal, PageHeader, Spinner, Status, Table, Tabs, Td, Textarea, toast } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDate, money, usePaged } from "@/lib/hooks";

/** A-10: финансы — заказы, события провайдера (webhook), возвраты. */
export default function Finance() {
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const p = new URLSearchParams(location.search).get("q");
    if (p) setQ(p);
  }, []);
  const list = usePaged<any>("/orders/", { status, q });
  const [sel, setSel] = useState<any>(null);
  const [detail, setDetail] = useState<any>(null);
  const [reason, setReason] = useState("");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<any>(null);
  const open = async (o: any) => {
    setSel(o);
    setError(null);
    setAmount(String(Math.round(o.amount)));
    setDetail(await api(`/orders/${o.id}/`));
  };
  const refund = async () => {
    try {
      await api(`/orders/${sel.id}/`, { method: "POST", body: { amount, reason } });
      toast("Возврат оформлен, доступ отозван");
      setSel(null);
      setReason("");
      list.reload();
    } catch (e) {
      setError(e);
    }
  };
  return (
    <div>
      <PageHeader title="Заказы и платежи" subtitle="Доступ выдаётся только по webhook с валидной подписью" actions={<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Телефон, услуга, ID платежа" className="h-10 w-72 rounded-lg border border-[#d9dde5] bg-white px-3 text-sm outline-none focus:border-ember" />} />
      <Tabs value={status} onChange={setStatus} items={[{ key: "", label: "Все" }, { key: "PAID", label: "Оплачены" }, { key: "PENDING", label: "Ожидают" }, { key: "FAILED,EXPIRED", label: "Неуспешные" }, { key: "REFUNDED", label: "Возвраты" }]} />
      {list.loading && !list.items.length ? <Spinner /> : (
        <Table head={["Заказ", "Клиент", "Сумма", "Статус", "Создан", "Оплачен", ""]} empty={!list.items.length}>
          {list.items.map((o) => (
            <tr key={o.id} className="hover:bg-fog/50">
              <Td><div className="font-medium">{o.title}</div><div className="text-xs text-pewter">№ {String(o.id).slice(0, 8)}</div></Td>
              <Td>{o.account.name}<div className="tabular text-xs text-pewter">{o.account.phone}</div></Td>
              <Td className="tabular font-medium">{money(o.amount, o.currency)}</Td>
              <Td><Status s={o.status} /></Td>
              <Td>{fmtDate(o.created_at)}</Td>
              <Td>{fmtDate(o.paid_at)}</Td>
              <Td><Button size="sm" variant="ghost" onClick={() => open(o)}>Детали</Button></Td>
            </tr>
          ))}
        </Table>
      )}
      {list.more ? <Button variant="secondary" className="mt-4" onClick={list.more}>Показать ещё</Button> : null}
      <Modal open={!!sel} onClose={() => setSel(null)} title={sel?.title || ""} wide footer={sel?.status === "PAID" ? <Button variant="danger" onClick={refund} disabled={!reason}>Оформить возврат</Button> : undefined}>
        <ErrorBox error={error} />
        <h3 className="mb-2 font-semibold">События провайдера</h3>
        {!detail ? <Spinner /> : (
          <Table head={["Событие", "Подпись", "Время", "Подробности"]} empty={!detail.events.length}>
            {detail.events.map((e: any, i: number) => (
              <tr key={i}><Td>{e.type}</Td><Td>{e.valid ? <Badge tone="success">валидна</Badge> : <Badge tone="danger">невалидна</Badge>}</Td><Td>{fmtDate(e.at)}</Td><Td className="text-xs text-graphite">{humanize(e.payload)}</Td></tr>
            ))}
          </Table>
        )}
        {detail?.refunds?.length ? <div className="mt-4 text-sm">Возвраты: {detail.refunds.map((r: any) => `${money(r.amount)} — ${r.reason} (${r.by})`).join("; ")}</div> : null}
        {sel?.status === "PAID" ? (
          <div className="mt-6 grid grid-cols-2 gap-3">
            <Input label="Сумма возврата" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <Textarea label="Причина (обязательно)" value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-10" />
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
