"use client";
import Link from "next/link";
import { useState } from "react";

import { Badge, Button, ErrorBox, Input, Modal, PageHeader, Select, Spinner, Table, Td, Textarea, toast } from "@/components/ui";
import { api, uuid } from "@/lib/api";
import { fmtDate, usePaged } from "@/lib/hooks";

const KINDS: [string, string][] = [["", "Все типы"], ["TASK", "Задания"], ["REFERRAL", "Рефералы"], ["PROMO", "Промо"], ["COMPENSATION", "Компенсации"], ["SPEND", "Списания"], ["REVERSAL", "Сторно"], ["REFUND", "Возвраты"]];

/** A-09: бонусный журнал (append-only) и ручные операции с обязательной причиной. */
export default function Ledger() {
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const list = usePaged<any>("/ledger/", { q, kind });
  const [modal, setModal] = useState<null | { reverse?: any }>(null);
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<any>(null);
  const submit = async () => {
    try {
      const body = modal?.reverse ? { reverse_entry: modal.reverse.id, reason } : { phone, amount: Number(amount), reason };
      await api("/ledger/", { method: "POST", body, headers: { "Idempotency-Key": uuid() } });
      toast("Операция проведена");
      setModal(null);
      setReason("");
      setAmount("");
      list.reload();
    } catch (e) {
      setError(e);
    }
  };
  return (
    <div>
      <PageHeader title="Журнал кирпичей" subtitle="Записи нельзя изменить или удалить — только сторнировать новой записью" actions={<Button onClick={() => { setError(null); setModal({}); }}>Ручная операция</Button>} />
      <div className="mb-4 flex gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Телефон или имя" className="h-10 w-72 rounded-lg border border-[#d9dde5] bg-white px-3 text-sm outline-none focus:border-ember" />
        <div className="w-56"><Select value={kind} onChange={(e) => setKind(e.target.value)} options={KINDS} /></div>
      </div>
      {list.loading && !list.items.length ? <Spinner /> : (
        <Table head={["Пользователь", "Операция", "Тип", "Сумма", "Кем", "Дата", ""]} empty={!list.items.length}>
          {list.items.map((e) => (
            <tr key={e.id}>
              <Td><Link href={`/users/${e.account.id}`} className="hover:underline">{e.account.name || e.account.phone}</Link></Td>
              <Td>{e.title}{e.comment ? <div className="text-xs text-pewter">{e.comment}</div> : null}</Td>
              <Td><Badge tone={e.kind === "REVERSAL" ? "danger" : e.kind === "SPEND" ? "neutral" : "success"}>{e.kind}</Badge></Td>
              <Td className={`tabular font-semibold ${e.amount > 0 ? "text-success" : ""}`}>{e.amount > 0 ? "+" : ""}{e.amount}</Td>
              <Td>{e.created_by}</Td>
              <Td>{fmtDate(e.created_at)}</Td>
              <Td>{e.kind !== "REVERSAL" ? <Button size="sm" variant="ghost" onClick={() => { setError(null); setModal({ reverse: e }); }}>Сторно</Button> : null}</Td>
            </tr>
          ))}
        </Table>
      )}
      {list.more ? <Button variant="secondary" className="mt-4" onClick={list.more}>Показать ещё</Button> : null}
      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.reverse ? `Сторно: ${modal.reverse.title}` : "Ручная операция"} footer={<Button onClick={submit} disabled={!reason || (!modal?.reverse && (!phone || !amount))}>Провести</Button>}>
        <ErrorBox error={error} />
        <div className="space-y-3">
          {!modal?.reverse ? (
            <>
              <Input label="Телефон пользователя" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+996…" />
              <Input label="Сумма (− для списания)" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </>
          ) : <p className="text-sm">Будет создана обратная запись на {-modal.reverse.amount} кирпичей.</p>}
          <Textarea label="Причина (обязательно)" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      </Modal>
    </div>
  );
}
