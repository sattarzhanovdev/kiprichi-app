"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";

import { NewLeadModal, StageModal } from "@/components/LeadForms";
import { Badge, Button, ErrorBox, PageHeader, Spinner, Tabs } from "@/components/ui";
import { api } from "@/lib/api";
import { SOURCE_TAG, STAGE_KEYS, STAGES, ago, price } from "@/lib/hooks";

/** W-08: воронка сделок — канбан с перетаскиванием и список по этапу. */
function LeadsBoard() {
  const router = useRouter();
  const params = useSearchParams();
  const [view, setView] = useState<"board" | "list">(params.get("stage") ? "list" : "board");
  const [stage, setStage] = useState(params.get("stage") || "NEW");
  const [cols, setCols] = useState<Record<string, any[]> | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [error, setError] = useState<any>(null);
  const [drag, setDrag] = useState<any>(null);
  const [move, setMove] = useState<{ lead: any; stage: string } | null>(null);
  const [creating, setCreating] = useState(params.get("new") === "1");

  const load = useCallback(async () => {
    try {
      const pages = await Promise.all(STAGE_KEYS.map((s) => api<any>("/crm/leads/", { params: { stage: s, page_size: 50 } })));
      setCols(Object.fromEntries(STAGE_KEYS.map((s, i) => [s, pages[i].results])));
      setCounts(pages[0].counts || {});
      setError(null);
    } catch (e) {
      setError(e);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const card = (l: any) => (
    <Link key={l.id} href={`/leads/${l.id}`} draggable onDragStart={() => setDrag(l)} onDragEnd={() => setDrag(null)}
      className="block rounded-lg border border-[#e3e6ec] bg-white p-3 shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:border-ember">
      <div className="flex items-start justify-between gap-2">
        <div className="truncate text-sm font-semibold">{l.contact.name}</div>
        <span className="shrink-0 text-[11px] text-pewter">{ago(l.created_at)}</span>
      </div>
      <div className="mt-0.5 line-clamp-2 text-xs text-graphite">{l.summary || l.listing_title || l.property_title || "Без описания"}</div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Badge>{SOURCE_TAG[l.source] || l.source_label}</Badge>
        {l.deal_amount ? <Badge tone="success">{price(l.deal_amount)}</Badge> : null}
        {l.responsible_name ? <span className="ml-auto truncate text-[11px] text-pewter">{l.responsible_name}</span> : null}
      </div>
    </Link>
  );

  return (
    <div>
      <PageHeader title="Сделки" subtitle="Перетащите карточку, чтобы сменить этап"
        actions={<><Button variant="secondary" onClick={() => setView(view === "board" ? "list" : "board")}>{view === "board" ? "Списком" : "Канбан"}</Button><Button onClick={() => setCreating(true)}>+ Обращение</Button></>} />
      <ErrorBox error={error} />
      {!cols ? <Spinner /> : view === "board" ? (
        <div className="kp-scroll flex gap-3 overflow-x-auto pb-4">
          {STAGE_KEYS.map((s) => (
            <div key={s} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag && drag.stage !== s) setMove({ lead: drag, stage: s }); }}
              className={`flex w-[272px] shrink-0 flex-col rounded-xl bg-[#e9ecf1] p-2 ${drag && drag.stage !== s ? "outline-2 outline-dashed outline-ember/40" : ""}`}>
              <div className="flex items-center justify-between px-1.5 pb-2 pt-1 text-[13px] font-semibold">
                <span>{STAGES[s]}</span><span className="text-pewter">{counts[s] ?? cols[s].length}</span>
              </div>
              <div className="flex min-h-24 flex-col gap-2">{cols[s].map(card)}</div>
            </div>
          ))}
        </div>
      ) : (
        <>
          <Tabs value={stage} onChange={setStage} items={STAGE_KEYS.map((k) => ({ key: k, label: STAGES[k], count: counts[k] }))} />
          <div className="grid grid-cols-3 gap-3">{cols[stage].map(card)}</div>
          {!cols[stage].length ? <p className="py-10 text-center text-sm text-graphite">На этом этапе пусто</p> : null}
        </>
      )}
      <NewLeadModal open={creating} onClose={() => setCreating(false)} onSaved={(l) => { setCreating(false); router.push(`/leads/${l.id}`); }} />
      <StageModal lead={move?.lead} stage={move?.stage || null} onClose={() => setMove(null)} onDone={() => { setMove(null); load(); }} />
    </div>
  );
}

export default function LeadsPage() {
  return <Suspense fallback={<Spinner />}><LeadsBoard /></Suspense>;
}
