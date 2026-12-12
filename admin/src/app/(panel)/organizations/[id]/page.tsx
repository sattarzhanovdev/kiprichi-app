"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import { ListingMini } from "@/components/ListingBits";
import { Badge, Card, ErrorBox, Spinner, Status, Table, Td } from "@/components/ui";
import { fmtDate, money, useApi } from "@/lib/hooks";
import { STAGE } from "@/lib/ru";

/** Карточка организации: сотрудники, тариф, объявления, лиды и результаты. */
export default function OrganizationPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const q = useApi<any>(`/organizations/${id}/`);
  if (q.loading && !q.data) return <Spinner />;
  if (!q.data) return <ErrorBox error={q.error} />;
  const o = q.data;
  const stats: [string, any][] = [
    ["Объявлений", o.stats.listings], ["Опубликовано", o.stats.published], ["Просмотров", o.stats.views.toLocaleString("ru-RU")],
    ["Лидов", o.stats.leads], ["Сделок", o.stats.won], ["Сумма сделок", money(o.stats.revenue, "USD")],
  ];
  return (
    <div className="space-y-5">
      <button onClick={() => router.back()} className="text-sm font-medium text-ember-ink transition-opacity hover:opacity-75">‹ Назад</button>
      <div className="flex items-center gap-4">
        <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-card bg-ember-soft text-2xl font-semibold text-ember-ink">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {o.logo ? <img src={o.logo} alt="" className="h-full w-full object-cover" /> : o.name[0]}
        </div>
        <div>
          <div className="flex items-center gap-2"><Badge>{o.type}</Badge><Status s={o.verification_status} /></div>
          <h1 className="mt-1 text-[28px] font-semibold leading-9 tracking-[-0.022em]">{o.name}</h1>
          <div className="text-sm text-graphite">На платформе с {fmtDate(o.created_at, false)}</div>
        </div>
      </div>

      <div className="grid grid-cols-6 gap-4">
        {stats.map(([l, v]) => <Card key={l} className="p-4"><div className="text-xs text-graphite">{l}</div><div className="tabular mt-1 text-2xl font-semibold">{v}</div></Card>)}
      </div>

      <div className="grid grid-cols-[1fr_360px] gap-5">
        <div className="space-y-5">
          <Card className="p-6">
            <h2 className="mb-3 text-[17px] font-semibold">Объявления</h2>
            {o.listings.length ? <div className="grid grid-cols-2 gap-1">{o.listings.map((l: any) => <ListingMini key={l.id} l={l} />)}</div> : <p className="text-sm text-steel">Объявлений нет</p>}
            {o.stats.listings > o.listings.length ? <Link href={`/listings?organization=${o.id}`} className="mt-2 block text-sm text-ember-ink">Показаны последние {o.listings.length}</Link> : null}
          </Card>
          <Card className="p-6">
            <h2 className="mb-3 text-[17px] font-semibold">Последние лиды</h2>
            {o.leads.length ? (
              <Table head={["Клиент", "Этап", "Откуда", "Кто ведёт", "Создан"]}>
                {o.leads.map((l: any) => (
                  <tr key={l.id}>
                    <Td><div className="font-medium">{l.contact.name}</div><div className="text-xs text-pewter">{l.contact.phone}</div></Td>
                    <Td><Badge tone={STAGE[l.stage]?.[1]}>{STAGE[l.stage]?.[0] || l.stage}</Badge></Td>
                    <Td>{l.source}</Td><Td>{l.responsible || "—"}</Td><Td>{fmtDate(l.created_at)}</Td>
                  </tr>
                ))}
              </Table>
            ) : <p className="text-sm text-steel">Лидов пока нет</p>}
          </Card>
        </div>
        <div className="space-y-5">
          <Card className="p-5">
            <h2 className="mb-3 font-semibold">Реквизиты и контакты</h2>
            <div className="space-y-2 text-sm">
              {([["ИНН", o.inn], ["Телефон", o.phone], ["Контактное лицо", o.contact_person], ["Сайт", o.website], ["Юр. адрес", o.legal_address], ["Офис", o.actual_address]] as [string, string][])
                .map(([k, v]) => <div key={k} className="flex justify-between gap-3"><span className="text-graphite">{k}</span><span className="text-right">{v || "—"}</span></div>)}
            </div>
          </Card>
          <Card className="p-5">
            <h2 className="mb-3 font-semibold">Тариф</h2>
            {o.subscription ? (
              <div className="text-sm">
                <div className="flex items-center justify-between"><span className="text-[17px] font-semibold">{o.subscription.plan}</span><Status s={o.subscription.status} /></div>
                <div className="mt-1 text-graphite">Оплачено на {o.subscription.period} мес. · до {fmtDate(o.subscription.ends_at, false)}</div>
              </div>
            ) : <p className="text-sm text-steel">Без платного тарифа</p>}
          </Card>
          <Card className="p-5">
            <h2 className="mb-3 font-semibold">Сотрудники · {o.members.length}</h2>
            <div className="space-y-1">
              {o.members.map((m: any) => (
                <Link key={m.id} href={`/users/${m.id}`} className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-fog">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-fog font-semibold">{m.name[0]}</div>
                  <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{m.name}</div><div className="text-xs text-pewter">{m.role}</div></div>
                  {m.status !== "ACTIVE" ? <Badge>{m.status === "INVITED" ? "Приглашён" : "Отключён"}</Badge> : null}
                </Link>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
