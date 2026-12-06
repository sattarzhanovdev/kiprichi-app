"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";

import { useCab } from "@/components/Shell";
import { Badge, Button, Card, ErrorBox, Modal, PageHeader, Spinner, Table, Td, toast } from "@/components/ui";
import { idem, post } from "@/lib/api";
import { fmtDate, requestLine, useApi } from "@/lib/hooks";

const ITEM: Record<string, [string, "ember" | "neutral" | "success" | "danger"]> = {
  AVAILABLE: ["Доступен", "ember"], SOLD: ["Продан", "success"], WITHDRAWN: ["Снят", "neutral"],
};

/** Подборка: продавец видит клиентов и статусы, покупатель — только обезличенные запросы и покупает выбранные. */
export default function OfferPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { can } = useCab();
  const q = useApi<any>(`/exchange/offers/${id}/`);
  const wallet = useApi<any>(can("billing") ? "/exchange/wallet/" : null, { page_size: 1 });
  const [sel, setSel] = useState<Record<string, boolean>>({});
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const o = q.data;
  if (!o) return q.error ? <ErrorBox error={q.error} /> : <Spinner />;
  const available = o.items.filter((i: any) => i.status === "AVAILABLE");
  const chosen = available.filter((i: any) => sel[i.id]);
  const buying = chosen.length ? chosen : available;
  const unit = Number(o.price_per_contact);
  const total = unit * buying.length;
  const balance = wallet.data ? Number(wallet.data.balance) : null;
  const short = balance !== null && total > balance;

  const buy = async () => {
    setBusy(true);
    try {
      const r = await post(`/exchange/offers/${id}/buy/`, { item_ids: chosen.length ? chosen.map((i: any) => i.id) : undefined }, { headers: idem() });
      toast(r.awaiting_consent ? `Куплено ${r.items}. ${r.awaiting_consent} ждут согласия клиента` : `Куплено ${r.items} — контакты в разделе «Клиенты»`);
      router.push("/exchange/deals");
    } catch (e: any) {
      toast(e.code === "insufficient_funds" ? "Недостаточно средств — пополните баланс" : e.message);
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  };
  const cancel = async () => {
    if (!window.confirm("Снять подборку? Уже проданные контакты останутся у покупателей.")) return;
    try {
      await post(`/exchange/offers/${id}/cancel/`);
      q.reload();
    } catch (e: any) {
      toast(e.message);
    }
  };

  return (
    <div>
      <PageHeader title={o.title} subtitle={`${o.mine ? (o.recipient ? `Передача риелтору ${o.recipient.name}` : "Ваша подборка на бирже") : `Продавец: ${o.seller}`} · ${fmtDate(o.created_at, false)}`}
        actions={o.mine ? (o.status === "ACTIVE" ? <Button variant="danger" onClick={cancel}>Снять подборку</Button> : null) : available.length ? (
          <Button onClick={() => setConfirm(true)}>{unit ? `Купить ${buying.length} за ${total.toLocaleString("ru-RU")} сом` : `Принять ${buying.length}`}</Button>
        ) : null} />
      <div className="mb-4 grid grid-cols-4 gap-3">
        <Card className="!p-4"><div className="text-[13px] text-graphite">Цена за контакт</div><div className="tabular mt-1 text-xl font-semibold">{unit ? `${unit.toLocaleString("ru-RU")} сом` : "Бесплатно"}</div></Card>
        <Card className="!p-4"><div className="text-[13px] text-graphite">Доступно</div><div className="tabular mt-1 text-xl font-semibold">{o.available} из {o.total}</div></Card>
        <Card className="!p-4"><div className="text-[13px] text-graphite">С согласием клиента</div><div className="tabular mt-1 text-xl font-semibold">{o.consented}</div><div className="text-xs text-pewter">придут сразу после оплаты</div></Card>
        <Card className="!p-4"><div className="text-[13px] text-graphite">{o.mine ? "Продано" : "Ваш баланс"}</div><div className="tabular mt-1 text-xl font-semibold">{o.mine ? o.sold : balance !== null ? `${Math.round(balance).toLocaleString("ru-RU")} сом` : "—"}</div>
          {!o.mine && can("billing") ? <Link href="/exchange/wallet" className="text-xs text-ember">Пополнить →</Link> : null}</Card>
      </div>
      {o.description ? <Card className="mb-4"><p className="whitespace-pre-line text-sm text-graphite">{o.description}</p></Card> : null}
      {!o.mine && available.length ? <p className="mb-2 text-sm text-graphite">Отметьте нужные запросы или купите всю подборку целиком. Комиссия биржи {o.commission_pct}% удерживается с продавца.</p> : null}
      <Table head={o.mine ? ["Клиент", "Что ищет", "Согласие", "Статус"] : ["", "Что ищет", "Сделок у продавца", "Добавлен", "Согласие", "Статус"]}>
        {o.items.map((it: any) => (
          <tr key={it.id}>
            {o.mine ? <Td><Link href={`/clients/${it.contact.id}`} className="font-medium text-ember">{it.contact.name}</Link><div className="text-xs text-pewter">{it.contact.phone}</div></Td> :
              <Td className="w-10">{it.status === "AVAILABLE" ? <input type="checkbox" className="accent-[#ff5900]" checked={!!sel[it.id]} onChange={() => setSel({ ...sel, [it.id]: !sel[it.id] })} /> : null}</Td>}
            <Td>{requestLine(it.summary)}</Td>
            {!o.mine ? <Td className="tabular">{it.summary?.leads_count ?? 0}</Td> : null}
            {!o.mine ? <Td className="text-pewter">{it.summary?.added || "—"}</Td> : null}
            <Td>{it.has_consent ? <Badge tone="success">Есть</Badge> : <span className="text-xs text-pewter">Спросим по SMS</span>}</Td>
            <Td><Badge tone={ITEM[it.status]?.[1] || "neutral"}>{ITEM[it.status]?.[0] || it.status}</Badge></Td>
          </tr>
        ))}
      </Table>
      <Modal open={confirm} onClose={() => setConfirm(false)} title={unit ? "Подтвердите покупку" : "Принять контакты"}
        footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>Отмена</Button>{short ? <Link href="/exchange/wallet" className="inline-flex h-9 items-center rounded-lg bg-ember px-4 text-sm font-semibold text-white">Пополнить баланс</Link> : <Button loading={busy} onClick={buy}>{unit ? `Оплатить ${total.toLocaleString("ru-RU")} сом` : "Принять"}</Button>}</>}>
        <div className="space-y-2 text-sm text-graphite">
          <p>Контактов: <b className="text-ink">{buying.length}</b>, из них с согласием: <b className="text-ink">{buying.filter((i: any) => i.has_consent).length}</b>.</p>
          {unit ? <p>Со счёта спишется <b className="text-ink">{total.toLocaleString("ru-RU")} сом</b>. За клиентов без согласия деньги вернутся, если они откажут или не ответят за 7 дней.</p> : null}
          {short ? <p className="text-danger">На балансе {Math.round(balance!).toLocaleString("ru-RU")} сом — не хватает {Math.round(total - balance!).toLocaleString("ru-RU")} сом.</p> : null}
          <p className="text-xs text-pewter">Клиенты, которые уже есть в вашей базе, не покупаются и не оплачиваются.</p>
        </div>
      </Modal>
    </div>
  );
}
