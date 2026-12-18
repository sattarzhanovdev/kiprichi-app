"use client";
import { useParams } from "next/navigation";

import { Avatar, Expandable, Fact, fmtDay, Group, Hero, Listings, Note, num, Row, Section, Stat, Tag } from "@/components/Detail";
import { Badge, ErrorBox, Spinner, STATUS_LABEL, Status } from "@/components/ui";
import { fmtDate, money, useApi } from "@/lib/hooks";
import { plural, STAGE } from "@/lib/ru";

/** Карточка организации: сотрудники, тариф, объявления, лиды и результаты. */
export default function OrganizationPage() {
  const { id } = useParams<{ id: string }>();
  const q = useApi<any>(`/organizations/${id}/`);
  if (q.loading && !q.data) return <Spinner />;
  if (!q.data) return <ErrorBox error={q.error} />;
  const o = q.data;
  const st = o.stats;
  const cover = o.listings.find((l: any) => l.photos?.length)?.photos[0].split("?preview=")[0]; // обложка широкая, берём оригинал
  const site = o.website ? (/^https?:\/\//.test(o.website) ? o.website : `https://${o.website}`) : null;
  return (
    <div className="space-y-8 pb-10">
      <Hero cover={cover} photo={o.logo} name={o.name}
        lines={[
          `${num(st.listings)} ${plural(st.listings, ["публикация", "публикации", "публикаций"])} · ${o.members.length} ${plural(o.members.length, ["сотрудник", "сотрудника", "сотрудников"])}`,
          `На Кирпичах с ${fmtDay(o.created_at)}`,
        ]}
        tags={<><Tag tone="blue">{o.type}</Tag><Tag tone={o.verification_status === "APPROVED" ? "success" : "warning"}>{STATUS_LABEL[o.verification_status] || o.verification_status}</Tag></>} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat value={num(st.published)} label="на витрине" />
        <Stat value={num(st.views)} label={plural(st.views, ["просмотр", "просмотра", "просмотров"])} />
        <Stat value={num(st.leads)} label={plural(st.leads, ["лид", "лида", "лидов"])} />
        <Stat value={num(st.won)} label={plural(st.won, ["сделка", "сделки", "сделок"])} />
        <Stat value={money(st.revenue, "USD")} label="сумма сделок" />
      </div>

      <div className="grid items-start gap-x-8 gap-y-9 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-10">
          <Listings items={o.listings} total={st.listings} />
          <Section title="Последние лиды" count={st.leads}>
            {o.leads.length ? (
              <Expandable items={o.leads} limit={6} wrap={(c) => <Group>{c}</Group>} render={(l: any) => (
                <Row key={l.id} lead={<Avatar name={l.contact.name || "?"} size={40} radius={12} />} title={l.contact.name || l.contact.phone}
                  subtitle={[l.contact.phone, l.source, l.responsible ? `ведёт ${l.responsible}` : null].filter(Boolean).join(" · ")}
                  value={<><Badge tone={STAGE[l.stage]?.[1]}>{STAGE[l.stage]?.[0] || l.stage}</Badge><div className="mt-1 text-[13px] text-pewter">{fmtDate(l.created_at, false)}</div></>} />
              )} />
            ) : <Note>Лидов пока нет</Note>}
          </Section>
        </div>
        <aside className="min-w-0 space-y-8">
          <Section title="Сотрудники" count={o.members.length}>
            {o.members.length ? (
              <Expandable items={o.members} limit={6} wrap={(c) => <Group>{c}</Group>} render={(m: any) => (
                <Row key={m.id} lead={<Avatar photo={m.photo} name={m.name} size={40} radius={12} />} title={m.name} href={`/users/${m.id}`}
                  subtitle={`${m.role}${m.status === "ACTIVE" ? "" : m.status === "INVITED" ? " · приглашён" : " · отключён"}`} />
              )} />
            ) : <Note>Сотрудников пока нет</Note>}
          </Section>
          <Section title="Тариф">
            {o.subscription ? (
              <Group><Row icon="layers" title={o.subscription.plan} subtitle={`На ${o.subscription.period} мес. · до ${fmtDay(o.subscription.ends_at)}`} value={<Status s={o.subscription.status} />} /></Group>
            ) : <Note>Без платного тарифа</Note>}
          </Section>
          <Section title="Контакты и реквизиты">
            <Group>
              {o.phone ? <Row icon="phone" title={<span className="tabular">{o.phone}</span>} subtitle={o.contact_person || "Телефон"} href={`tel:${o.phone}`} /> : null}
              {site ? <Row icon="globe" title={o.website} subtitle="Сайт" href={site} /> : null}
              <Fact label="ИНН" value={o.inn} />
              {!o.phone ? <Fact label="Контактное лицо" value={o.contact_person} /> : null}
              <Fact label="Юр. адрес" value={o.legal_address} />
              <Fact label="Офис" value={o.actual_address} />
            </Group>
          </Section>
        </aside>
      </div>
    </div>
  );
}
