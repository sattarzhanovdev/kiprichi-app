"use client";
import { useState } from "react";

import { OfferCard } from "@/components/OfferCard";
import { Button, Card, Empty, ErrorBox, PageHeader, Select, Spinner } from "@/components/ui";
import { useApi, usePaged } from "@/lib/hooks";

/** Биржа контактов: базы клиентов от других риелторов и агентств. */
export default function Market() {
  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  const cities = useApi<any[]>("/geo/cities/");
  const list = usePaged<any>("/exchange/offers/", { scope: "market", q: q || undefined, city: city || undefined });
  return (
    <div>
      <PageHeader title="Биржа контактов" subtitle="Покупайте клиентские запросы у других риелторов — платите только за тех, кто согласился на передачу" />
      <Card className="mb-4 !bg-[#fff8f3] !p-4 text-[13px] leading-5 text-graphite">
        <b className="text-ink">Как устроено.</b> До покупки вы видите только обезличенный запрос: что ищет клиент, бюджет, район. Контакты с согласием приходят сразу после оплаты.
        Остальным клиентам продавец отправляет SMS — если клиент не разрешит передачу за 7 дней, деньги за него вернутся на ваш баланс.
      </Card>
      <div className="mb-4 flex gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Поиск по названию и описанию" className="h-9 w-80 rounded-lg border border-[#d9dde5] bg-white px-3 text-sm outline-none focus:border-ember" />
        <Select value={city} onChange={(e) => setCity(e.target.value)} className="!w-48" options={[["", "Все города"], ...((cities.data || []).map((c) => [c.id, c.name]) as [string, string][])]} />
      </div>
      <ErrorBox error={list.error} />
      {list.loading && !list.items.length ? <Spinner /> : list.items.length ? (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">{list.items.map((o) => <OfferCard key={o.id} o={o} />)}</div>
      ) : <Empty text="Пока никто не выставил базы. Выставьте свою: Клиенты → выберите клиентов → «Продать на бирже»" />}
      {list.more ? <div className="mt-3 text-center"><Button variant="secondary" onClick={list.more}>Показать ещё</Button></div> : null}
    </div>
  );
}
