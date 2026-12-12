"use client";
import { useEffect, useState } from "react";

import { Badge, Button, Card, Empty, ErrorBox, PageHeader, Spinner, Status, Tabs, Textarea, toast } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDate, usePaged } from "@/lib/hooks";

const TYPE: Record<string, string> = { REALTOR: "Риелтор", AGENCY: "Агентство", COMPANY: "Риелторская компания", DEVELOPER: "Застройщик" };
const SPEC: Record<string, string> = { SALE: "Продажа", RENT: "Аренда", NEW_BUILDING: "Новостройки", COMMERCIAL: "Коммерция" };

/** A-03: заявки на профессиональные роли — проверка документов, одобрение / запрос уточнений / отказ. */
export default function Roles() {
  const [status, setStatus] = useState("PENDING");
  const list = usePaged<any>("/role-applications/", { status });
  const [sel, setSel] = useState<any>(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<any>(null);
  useEffect(() => setSel(list.items[0] || null), [list.items]);

  const act = async (a: string) => {
    setBusy(true);
    setError(null);
    try {
      await api(`/role-applications/${sel.id}/${a}/`, { method: "POST", body: { comment } });
      toast({ approve: "Роль одобрена", reject: "Заявка отклонена", "request-info": "Запрошены уточнения", revoke: "Роль отозвана" }[a] || "Готово");
      setComment("");
      list.reload();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Заявки на роли" subtitle="Риелторы, агентства и застройщики получают кабинет после проверки" />
      <Tabs value={status} onChange={setStatus} items={[{ key: "PENDING", label: "На проверке" }, { key: "NEEDS_INFO", label: "Ждут уточнений" }, { key: "APPROVED", label: "Одобрены" }, { key: "REJECTED", label: "Отклонены" }]} />
      <div className="grid grid-cols-[340px_1fr] gap-6">
        <div className="space-y-2">
          {list.loading && !list.items.length ? <Spinner /> : !list.items.length ? <Empty /> : list.items.map((r) => (
            <button key={r.id} onClick={() => setSel(r)} className={`w-full rounded-card border p-3 text-left transition-[background-color,border-color,box-shadow] duration-150 ${sel?.id === r.id ? "border-ember/50 bg-ember-tint shadow-[0_0_0_3px_rgba(233,137,54,0.12)]" : "border-line-soft bg-paper shadow-card hover:border-line"}`}>
              <div className="flex items-center justify-between"><span className="font-medium">{r.full_name || r.account.name}</span><Badge>{TYPE[r.type]}</Badge></div>
              <div className="text-xs text-pewter">{r.account.phone} · {fmtDate(r.submitted_at)}</div>
            </button>
          ))}
        </div>
        {!sel ? <Empty text="Выберите заявку" /> : (
          <Card className="p-6">
            <div className="flex items-center gap-2"><Status s={sel.status} /><Badge>{TYPE[sel.type]}</Badge></div>
            <h2 className="mt-2 text-2xl font-semibold">{sel.full_name}</h2>
            <div className="text-graphite">{sel.account.phone} · аккаунт «{sel.account.name}»</div>
            <dl className="mt-4 grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
              <dt className="text-graphite">Опыт</dt><dd>{sel.experience_years} лет</dd>
              <dt className="text-graphite">Специализация</dt><dd>{sel.specializations.map((s: string) => SPEC[s] || s).join(", ") || "—"}</dd>
              <dt className="text-graphite">Районы</dt><dd>{sel.districts.join(", ") || "—"}</dd>
              <dt className="text-graphite">Телефон для клиентов</dt><dd>{sel.public_phone || "—"}</dd>
              {sel.type !== "REALTOR" ? (
                <>
                  <dt className="text-graphite">Организация</dt><dd>{sel.org_data.legal_form} {sel.org_data.name}</dd>
                  <dt className="text-graphite">ИНН</dt><dd className="tabular">{sel.org_data.inn}</dd>
                  <dt className="text-graphite">Юр. адрес</dt><dd>{sel.org_data.legal_address || "—"}</dd>
                </>
              ) : null}
            </dl>
            {sel.about ? <p className="mt-4 text-sm">{sel.about}</p> : null}
            <h3 className="mt-6 font-semibold">Документы</h3>
            <div className="mt-2 grid grid-cols-3 gap-4">
              {sel.documents.map((d: any) => (
                <a key={d.id} href={d.url} target="_blank" rel="noreferrer" className="rounded-xl border border-line-soft bg-paper p-2 transition-colors hover:bg-fog">
                  {/\.(jpe?g|png|webp)$/i.test(d.name) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={d.url} alt="" className="aspect-[4/3] w-full rounded-lg bg-fog object-cover" />
                  ) : <div className="flex aspect-[4/3] items-center justify-center rounded-lg bg-fog text-sm text-graphite">PDF</div>}
                  <div className="mt-1 truncate text-xs">{d.kind} · {d.name}</div>
                </a>
              ))}
              {!sel.documents.length ? <div className="text-sm text-danger">Документы не загружены</div> : null}
            </div>
            {sel.decision_comment ? <div className="mt-4 rounded-xl bg-fog px-4 py-3 text-sm">Комментарий решения: {sel.decision_comment}</div> : null}
            <ErrorBox error={error} />
            <div className="mt-6 space-y-3">
              <Textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Комментарий заявителю (обязателен для отказа и запроса уточнений)" />
              <div className="flex gap-2">
                {sel.status !== "APPROVED" ? <Button onClick={() => act("approve")} loading={busy}>Одобрить</Button> : null}
                {sel.status === "PENDING" ? <Button variant="secondary" onClick={() => act("request-info")} disabled={!comment}>Запросить уточнения</Button> : null}
                {sel.status === "PENDING" ? <Button variant="danger" onClick={() => act("reject")} disabled={!comment}>Отклонить</Button> : null}
                {sel.status === "APPROVED" ? <Button variant="danger" onClick={() => act("revoke")} disabled={!comment}>Отозвать роль</Button> : null}
              </div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
