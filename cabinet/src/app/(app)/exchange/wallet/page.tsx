"use client";
import { useState } from "react";

import { useCab } from "@/components/Shell";
import { Badge, Button, Card, Empty, ErrorBox, Input, PageHeader, Spinner, Table, Td, toast } from "@/components/ui";
import { idem, post } from "@/lib/api";
import { fmtDate, useApi, usePaged } from "@/lib/hooks";

const KIND: Record<string, [string, "success" | "danger" | "neutral" | "ember"]> = {
  TOPUP: ["Пополнение", "success"], PURCHASE: ["Покупка", "neutral"], SALE: ["Продажа", "success"], COMMISSION: ["Комиссия", "neutral"],
  REFUND: ["Возврат", "ember"], ADJUST: ["Корректировка", "neutral"],
};

/** Баланс для биржи контактов: пополнение и журнал операций. */
export default function WalletPage() {
  const { can } = useCab();
  if (!can("billing")) return <Empty text="Баланс организации видит только руководитель" />;
  return <Wallet />;
}

function Wallet() {
  const summary = useApi<any>("/exchange/wallet/", { page_size: 1 });
  const list = usePaged<any>("/exchange/wallet/");
  const [amount, setAmount] = useState("1000");
  const [busy, setBusy] = useState(false);

  const topup = async () => {
    setBusy(true);
    try {
      const r = await post("/exchange/wallet/topup/", { amount, return_url: location.href }, { headers: idem() });
      if (r.payment_url) location.assign(r.payment_url);
    } catch (e: any) {
      toast(e.status === 503 ? "Онлайн-оплата пока не подключена. Для пополнения напишите в поддержку «Кирпичей»" : e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Баланс" subtitle="Деньги для покупки баз и выручка от продаж на бирже" />
      <div className="grid grid-cols-2 gap-4">
        <Card>
          <div className="text-[13px] text-graphite">Доступно</div>
          <div className="tabular mt-1 text-[32px] font-semibold leading-10">{summary.data ? `${Math.round(Number(summary.data.balance)).toLocaleString("ru-RU")} сом` : "…"}</div>
          {summary.data ? <div className="mt-1 text-xs text-pewter">Комиссия биржи с продаж: {summary.data.commission_pct}%</div> : null}
        </Card>
        <Card>
          <div className="text-[13px] text-graphite">Пополнить</div>
          <div className="mt-2 flex items-end gap-2">
            <div className="flex-1"><Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} /></div>
            <Button loading={busy} onClick={topup} disabled={Number(amount) < 100}>Пополнить</Button>
          </div>
          <div className="mt-2 flex gap-1.5">
            {["500", "1000", "5000", "10000"].map((v) => (
              <button key={v} onClick={() => setAmount(v)} className="h-7 rounded-full border border-[#d9dde5] px-2.5 text-xs hover:border-ember">{Number(v).toLocaleString("ru-RU")}</button>
            ))}
          </div>
        </Card>
      </div>
      <h2 className="mb-2 mt-6 font-semibold">Операции</h2>
      <ErrorBox error={list.error} />
      {list.loading && !list.items.length ? <Spinner /> : (
        <Table head={["Дата", "Операция", "Тип", "Сумма", "Остаток"]} empty={!list.items.length}>
          {list.items.map((e) => (
            <tr key={e.id}>
              <Td className="text-pewter">{fmtDate(e.created_at)}</Td>
              <Td>{e.title}</Td>
              <Td><Badge tone={KIND[e.kind]?.[1] || "neutral"}>{KIND[e.kind]?.[0] || e.kind}</Badge></Td>
              <Td className={`tabular font-medium ${Number(e.amount) > 0 ? "text-success" : ""}`}>{Number(e.amount) > 0 ? "+" : ""}{Math.round(Number(e.amount)).toLocaleString("ru-RU")} сом</Td>
              <Td className="tabular text-graphite">{Math.round(Number(e.balance_after)).toLocaleString("ru-RU")} сом</Td>
            </tr>
          ))}
        </Table>
      )}
      {list.more ? <div className="mt-3 text-center"><Button variant="secondary" onClick={list.more}>Показать ещё</Button></div> : null}
    </div>
  );
}
