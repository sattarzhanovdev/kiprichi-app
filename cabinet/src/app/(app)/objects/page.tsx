"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Badge, ErrorBox, PageHeader, Spinner, Table, Tabs, Td } from "@/components/ui";
import { LISTING_STATUS, price, usePaged } from "@/lib/hooks";

const FILTERS = [
  { key: "all", label: "Все" }, { key: "PUBLISHED", label: "В каталоге" }, { key: "PENDING", label: "На модерации" },
  { key: "none", label: "Не опубликованы" }, { key: "PAUSED,REJECTED", label: "Сняты / отказ" }, { key: "ARCHIVED", label: "Архив" },
];

/** W-04: объекты — таблица с внутренними полями CRM. */
export default function Objects() {
  const router = useRouter();
  const [f, setF] = useState("all");
  const [q, setQ] = useState("");
  const list = usePaged<any>("/properties/", { cabinet: "b2b", publication: f === "all" ? undefined : f, q: q || undefined });
  return (
    <div>
      <PageHeader title="Объекты" subtitle="Новый объект с фото и адресом на карте добавляется в приложении — здесь он появится сразу" />
      <div className="mb-3 flex items-center gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Адрес, название, собственник" className="h-9 w-80 rounded-lg border border-[#d9dde5] bg-white px-3 text-sm outline-none focus:border-ember" />
      </div>
      <Tabs value={f} onChange={setF} items={FILTERS} />
      <ErrorBox error={list.error} />
      {list.loading && !list.items.length ? <Spinner /> : (
        <Table head={["", "Объект", "Цена", "Статус", "Просмотры", "Лиды", "Заполнено", "Ответственный"]} empty={!list.items.length}>
          {list.items.map((p) => {
            const cover = p.media?.find((m: any) => m.is_cover) || p.media?.[0];
            const st = p.listing ? LISTING_STATUS[p.listing.status] || [p.listing.status, "neutral"] : null;
            return (
              <tr key={p.id} className="cursor-pointer" onClick={() => router.push(`/objects/${p.id}`)}>
                <Td className="w-20">{/* eslint-disable-next-line @next/next/no-img-element */}
                  {cover?.url ? <img src={`${cover.url}?preview=card`} alt="" className="h-12 w-16 rounded object-cover" /> : <div className="h-12 w-16 rounded bg-fog" />}</Td>
                <Td><div className="font-medium">{p.title || [p.category_name, p.attributes?.rooms ? `${p.attributes.rooms}-комн.` : null, p.attributes?.area_total ? `${p.attributes.area_total} м²` : null].filter(Boolean).join(", ")}</div>
                  <div className="text-xs text-pewter">{[p.district_name, p.address].filter(Boolean).join(", ")}</div></Td>
                <Td className="tabular whitespace-nowrap font-medium">{price(p.price, p.currency)}</Td>
                <Td><div className="flex flex-wrap gap-1">{st ? <Badge tone={st[1]}>{st[0]}</Badge> : <Badge>Черновик CRM</Badge>}{p.exclusive ? <Badge tone="ember">Эксклюзив</Badge> : null}</div></Td>
                <Td className="tabular">{p.listing?.views_count ?? "—"}</Td>
                <Td className="tabular">{p.leads_count}</Td>
                <Td><div className="flex items-center gap-2"><div className="h-1.5 w-16 overflow-hidden rounded bg-fog"><div className="h-full bg-ember" style={{ width: `${p.completeness_pct}%` }} /></div><span className="text-xs text-pewter">{p.completeness_pct}%</span></div></Td>
                <Td>{p.responsible_name || "—"}</Td>
              </tr>
            );
          })}
        </Table>
      )}
      {list.more ? <div className="mt-3 text-center"><button className="text-sm text-ember" onClick={list.more}>Показать ещё</button></div> : null}
    </div>
  );
}
