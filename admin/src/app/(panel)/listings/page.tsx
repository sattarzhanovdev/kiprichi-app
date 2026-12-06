"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { fullPrice, params } from "@/components/ListingBits";
import { Button, PageHeader, Select, Spinner, Status, Table, Tabs, Td } from "@/components/ui";
import { fmtDate, useApi, usePaged } from "@/lib/hooks";

const STATUS_TABS = [
  { key: "", label: "Все" }, { key: "PUBLISHED", label: "Опубликованы" }, { key: "PENDING", label: "На проверке" },
  { key: "REJECTED", label: "Отклонены" }, { key: "PAUSED", label: "Сняты" }, { key: "ARCHIVED,DRAFT", label: "Архив и черновики" },
];

/** Все объявления платформы с поиском и фильтрами. */
export default function ListingsPage() {
  return <Suspense fallback={<Spinner />}><Listings /></Suspense>;
}

function Listings() {
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [deal, setDeal] = useState("");
  const [district, setDistrict] = useState("");
  const filters = useApi<any>("/listings/filters/");
  const sp = useSearchParams();
  const organization = sp.get("organization") || "";
  const [q, setQ] = useState(sp.get("q") || "");
  const list = usePaged<any>("/listings/", { status, category, deal_type: deal, district, q, organization });
  return (
    <div>
      <PageHeader title="Объявления" subtitle={list.count !== null ? `Найдено: ${list.count}` : "Все объявления на платформе"}
        actions={<Link href="/map"><Button variant="secondary">Показать на карте</Button></Link>} />
      <Tabs value={status} onChange={setStatus} items={STATUS_TABS} />
      <div className="mb-4 grid grid-cols-[1fr_200px_160px_200px] gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Поиск: заголовок, адрес, имя или телефон автора" className="h-10 rounded-lg border border-[#d9dde5] bg-white px-3 text-sm outline-none focus:border-ember" />
        <Select value={category} onChange={(e) => setCategory(e.target.value)} options={[["", "Все категории"], ...((filters.data?.categories || []).map((c: any) => [c.code, c.name]) as [string, string][])]} />
        <Select value={deal} onChange={(e) => setDeal(e.target.value)} options={[["", "Продажа и аренда"], ["SALE", "Продажа"], ["RENT", "Аренда"]]} />
        <Select value={district} onChange={(e) => setDistrict(e.target.value)} options={[["", "Все районы"], ...((filters.data?.districts || []).map((d: any) => [d.id, d.name]) as [string, string][])]} />
      </div>
      {list.loading && !list.items.length ? <Spinner /> : (
        <Table head={["Объект", "Цена", "Район", "Автор", "Статус", "Просмотры", "Создано"]} empty={!list.items.length}>
          {list.items.map((l) => (
            <tr key={l.id} className="cursor-pointer hover:bg-fog/60" onClick={() => router.push(`/listings/${l.id}`)}>
              <Td>
                <Link href={`/listings/${l.id}`} className="flex items-center gap-3">
                  <div className="h-12 w-16 shrink-0 overflow-hidden rounded-[8px] bg-fog">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {l.cover ? <img src={l.cover} alt="" className="h-full w-full object-cover" /> : null}
                  </div>
                  <div className="min-w-0">
                    <div className="max-w-72 truncate font-medium">{l.title}</div>
                    <div className="text-xs text-graphite">{[l.category, l.deal_type, params(l)].filter(Boolean).join(" · ")}</div>
                  </div>
                </Link>
              </Td>
              <Td className="tabular whitespace-nowrap font-medium">{fullPrice(l.price, l.currency)}</Td>
              <Td>{l.district || "—"}</Td>
              <Td><div>{l.author.name}</div><div className="text-xs text-pewter">{l.organization || l.author.type}</div></Td>
              <Td><Status s={l.status} /></Td>
              <Td className="tabular">{l.views}</Td>
              <Td className="whitespace-nowrap">{fmtDate(l.created_at, false)}</Td>
            </tr>
          ))}
        </Table>
      )}
      {list.more ? <Button variant="secondary" className="mt-4" onClick={list.more}>Показать ещё</Button> : null}
    </div>
  );
}
