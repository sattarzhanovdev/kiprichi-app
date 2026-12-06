"use client";
import Link from "next/link";
import { useState } from "react";

import { OfferCard } from "@/components/OfferCard";
import { Button, Empty, ErrorBox, PageHeader, Spinner, Tabs } from "@/components/ui";
import { usePaged } from "@/lib/hooks";

/** Мои подборки на бирже и входящие предложения от других риелторов. */
export default function MyOffers() {
  const [tab, setTab] = useState<"mine" | "incoming">("mine");
  const list = usePaged<any>("/exchange/offers/", { scope: tab });
  return (
    <div>
      <PageHeader title="Мои подборки" subtitle="Выставленные базы и предложения, которые прислали вам"
        actions={<Link href="/clients" className="inline-flex h-9 items-center rounded-lg bg-ember px-4 text-sm font-semibold text-white">Выставить клиентов</Link>} />
      <Tabs value={tab} onChange={setTab} items={[{ key: "mine", label: "Я продаю и передаю" }, { key: "incoming", label: "Мне предлагают" }]} />
      <ErrorBox error={list.error} />
      {list.loading && !list.items.length ? <Spinner /> : list.items.length ? (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">{list.items.map((o) => <OfferCard key={o.id} o={o} />)}</div>
      ) : <Empty text={tab === "mine" ? "Вы ещё ничего не выставляли. Откройте «Клиенты», отметьте нужных и нажмите «Продать на бирже» или «Передать риелтору»." : "Вам пока никто не передавал контакты"} />}
      {list.more ? <div className="mt-3 text-center"><Button variant="secondary" onClick={list.more}>Показать ещё</Button></div> : null}
    </div>
  );
}
