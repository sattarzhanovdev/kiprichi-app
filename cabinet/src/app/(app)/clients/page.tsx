"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ClientModal } from "@/components/ClientModal";
import { OfferModal } from "@/components/OfferModal";
import { useCab } from "@/components/Shell";
import { Badge, Button, ErrorBox, PageHeader, Spinner, Table, Td } from "@/components/ui";
import { SOURCE_TAG, fmtDate, usePaged } from "@/lib/hooks";

/** W-06: клиенты — поиск, выбор нескольких для биржи или передачи. */
export default function Clients() {
  const router = useRouter();
  const { cabinet } = useCab();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Record<string, any>>({});
  const [mode, setMode] = useState<"MARKET" | "DIRECT" | null>(null);
  const [creating, setCreating] = useState(false);
  const list = usePaged<any>("/crm/contacts/", { q });
  const chosen = Object.values(sel);
  const toggle = (c: any) => setSel((s) => { const n = { ...s }; if (n[c.id]) delete n[c.id]; else n[c.id] = c; return n; });
  const allOn = list.items.length > 0 && list.items.every((c) => sel[c.id]);

  return (
    <div>
      <PageHeader title="Клиенты" subtitle={cabinet.title} actions={<Button onClick={() => setCreating(true)}>+ Клиент</Button>} />
      <div className="mb-3 flex items-center gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Имя или телефон" className="h-9 w-80 rounded-lg border border-[#d9dde5] bg-white px-3 text-sm outline-none focus:border-ember" />
        {chosen.length ? (
          <div className="ml-auto flex items-center gap-2 rounded-xl border border-ember/30 bg-ember-tint px-3 py-1.5 text-sm">
            <span className="font-medium">Выбрано: {chosen.length}</span>
            <Button size="sm" onClick={() => setMode("MARKET")}>Продать на бирже</Button>
            <Button size="sm" variant="secondary" onClick={() => setMode("DIRECT")}>Передать риелтору</Button>
            <button className="px-1 text-steel hover:text-ink" onClick={() => setSel({})}>×</button>
          </div>
        ) : null}
      </div>
      <ErrorBox error={list.error} />
      {list.loading && !list.items.length ? <Spinner /> : (
        <Table head={["", "Клиент", "Телефон", "Запрос", "Источник", "Согласие на передачу", "Ответственный", "Обновлён"]} empty={!list.items.length}>
          {list.items.map((c) => (
            <tr key={c.id} className="cursor-pointer" onClick={() => router.push(`/clients/${c.id}`)}>
              <Td className="w-10"><input type="checkbox" className="accent-[#ff5900]" checked={!!sel[c.id]} onClick={(e) => e.stopPropagation()} onChange={() => toggle(c)} /></Td>
              <Td><Link href={`/clients/${c.id}`} className="font-medium" onClick={(e) => e.stopPropagation()}>{c.name}</Link>{c.leads_count ? <span className="ml-2 text-xs text-pewter">{c.leads_count} лид.</span> : null}</Td>
              <Td className="tabular">{c.phone}</Td>
              <Td className="max-w-64 truncate text-graphite">{[c.request?.deal === "RENT" ? "Аренда" : c.request?.deal ? "Покупка" : null, c.request?.rooms ? `${c.request.rooms}к` : null, c.request?.budget_max ? `до $${Number(c.request.budget_max).toLocaleString("ru-RU")}` : null].filter(Boolean).join(" · ") || "—"}</Td>
              <Td>{c.origin_name ? <Badge tone="ember">Биржа · {c.origin_name}</Badge> : <Badge>{SOURCE_TAG[c.source] || c.source || "—"}</Badge>}</Td>
              <Td>{c.transfer_consent_at ? <Badge tone="success">Есть</Badge> : <span className="text-xs text-pewter">Нет</span>}</Td>
              <Td>{c.responsible_name || "—"}</Td>
              <Td className="text-pewter">{fmtDate(c.updated_at, false)}</Td>
            </tr>
          ))}
        </Table>
      )}
      <div className="mt-3 flex justify-between">
        {list.items.length ? <Button size="sm" variant="ghost" onClick={() => setSel(allOn ? {} : Object.fromEntries(list.items.map((c) => [c.id, c])))}>{allOn ? "Снять выбор" : "Выбрать все на странице"}</Button> : <span />}
        {list.more ? <Button variant="secondary" onClick={list.more}>Показать ещё</Button> : null}
      </div>
      <OfferModal contacts={chosen} mode={mode} onClose={() => setMode(null)} onDone={(o) => { setMode(null); setSel({}); router.push(`/exchange/offers/${o.id}`); }} />
      <ClientModal open={creating} onClose={() => setCreating(false)} onSaved={(c) => { setCreating(false); router.push(`/clients/${c.id}`); }} />
    </div>
  );
}
