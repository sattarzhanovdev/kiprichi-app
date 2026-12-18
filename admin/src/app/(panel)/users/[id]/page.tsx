"use client";
import Image from "next/image";
import { useParams } from "next/navigation";
import { useState } from "react";

import { Expandable, fmtDay, Group, Hero, Listings, Note, num, Reels, Row, Section, Stat, Tag } from "@/components/Detail";
import { GiveBricks } from "@/components/GiveBricks";
import { Button, ErrorBox, Modal, ORDER_STATUS, Spinner, STATUS_LABEL, Status, Textarea, toast } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDate, money, useApi } from "@/lib/hooks";
import { LEDGER_KIND, ORG_ROLE, plural, STAFF_ROLE } from "@/lib/ru";

const BASE = process.env.NEXT_PUBLIC_ADMIN_PATH || "";

/** A-02: карточка пользователя в стиле профиля из приложения; блокировка и ручная операция с кирпичами. */
export default function UserDetail() {
  const { id } = useParams<{ id: string }>();
  const u = useApi<any>(`/users/${id}/`);
  const [modal, setModal] = useState<null | "block" | "bonus">(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<any>(null);
  if (u.loading && !u.data) return <Spinner />;
  if (!u.data) return <ErrorBox error={u.error} />;
  const d = u.data;
  const st = d.stats;
  const cover = d.listings.find((l: any) => l.photos?.length)?.photos[0].split("?preview=")[0]; // обложка широкая, берём оригинал

  const blockToggle = async () => {
    try {
      await api(`/users/${id}/`, { method: "POST", body: { action: d.is_blocked ? "unblock" : "block", reason } });
      toast(d.is_blocked ? "Разблокирован" : "Заблокирован");
      setModal(null);
      setReason("");
      u.reload();
    } catch (e) {
      setError(e);
    }
  };

  return (
    <div className="space-y-8 pb-10">
      <Hero cover={cover} photo={d.photo} name={d.name || "Без имени"}
        lines={[
          `${num(st.listings)} ${plural(st.listings, ["публикация", "публикации", "публикаций"])}${d.city ? ` · ${d.city}` : ""}`,
          `На Кирпичах с ${fmtDay(d.date_joined)}`,
        ]}
        tags={<>
          {d.is_staff ? <Tag tone="ember">{STAFF_ROLE[d.staff_role] || "Сотрудник"}</Tag> : null}
          {d.roles.map((r: any) => <Tag key={r.type} tone={r.status === "APPROVED" ? "blue" : "neutral"}>{r.name}{r.status === "APPROVED" ? "" : ` · ${(STATUS_LABEL[r.status] || r.status).toLowerCase()}`}</Tag>)}
          {d.deleted ? <Tag tone="danger">Аккаунт удалён</Tag> : null}
        </>}
        actions={<>
          <Button onClick={() => setModal("bonus")}>Дать кирпичи</Button>
          <Button variant={d.is_blocked ? "secondary" : "danger"} onClick={() => { setError(null); setModal("block"); }}>{d.is_blocked ? "Разблокировать" : "Заблокировать"}</Button>
        </>} />

      {d.is_blocked ? <div className="rounded-[18px] bg-danger-tint px-5 py-4 text-[15px] text-danger">Заблокирован: {d.blocked_reason || "причина не указана"}</div> : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat value={num(d.balance)} label={plural(d.balance, ["кирпич", "кирпича", "кирпичей"])} accent={<Image src={`${BASE}/brick.png`} alt="" width={26} height={26} unoptimized />} />
        <Stat value={num(st.published)} label="на витрине" />
        <Stat value={num(st.views)} label={plural(st.views, ["просмотр", "просмотра", "просмотров"])} />
        <Stat value={money(st.paid)} label="оплачено всего" />
      </div>

      <div className="grid items-start gap-x-8 gap-y-9 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-10">
          <Listings items={d.listings} total={st.listings} />
          <Reels items={d.reels} />
        </div>
        <aside className="min-w-0 space-y-8">
          <Section title="Контакты">
            <Group>
              <Row icon="phone" title={<span className="tabular">{d.phone}</span>} subtitle="Телефон" href={`tel:${d.phone}`} />
              {d.email ? <Row icon="mail" title={d.email} subtitle="Почта" href={`mailto:${d.email}`} /> : null}
              {d.memberships.map((m: any) => (
                <Row key={m.id} icon="briefcase" title={m.organization} subtitle={`${ORG_ROLE[m.role] || m.role}${m.status === "ACTIVE" ? "" : m.status === "INVITED" ? " · приглашён" : " · отключён"}`} href={`/organizations/${m.id}`} />
              ))}
            </Group>
          </Section>
          <Section title="Заказы" count={st.orders}>
            {d.orders.length ? (
              <Expandable items={d.orders} limit={5} wrap={(c) => <Group>{c}</Group>} render={(o: any) => (
                <Row key={o.id} title={o.title} subtitle={fmtDate(o.created_at)}
                  value={<><div className="tabular mb-1 font-medium">{money(o.amount)}</div><Status s={o.status} label={ORDER_STATUS[o.status]} /></>} />
              )} />
            ) : <Note>Заказов пока нет</Note>}
          </Section>
          <Section title="Операции с кирпичами" count={st.ledger}>
            {d.ledger.length ? (
              <Expandable items={d.ledger} limit={6} wrap={(c) => <Group>{c}</Group>} render={(e: any) => (
                <Row key={e.id} title={e.title || LEDGER_KIND[e.kind] || e.kind} subtitle={`${LEDGER_KIND[e.kind] || e.kind} · ${fmtDate(e.created_at)}`}
                  value={<span className={`tabular font-semibold ${e.amount > 0 ? "text-success" : ""}`}>{e.amount > 0 ? "+" : "−"}{num(Math.abs(e.amount))}</span>} />
              )} />
            ) : <Note>Операций пока нет</Note>}
          </Section>
        </aside>
      </div>

      <Modal open={modal === "block"} onClose={() => setModal(null)} title={d.is_blocked ? "Разблокировать" : "Заблокировать пользователя"} footer={<Button variant={d.is_blocked ? "primary" : "danger"} onClick={blockToggle} disabled={!d.is_blocked && !reason}>Подтвердить</Button>}>
        <ErrorBox error={error} />
        {!d.is_blocked ? <><Textarea label="Причина (увидит пользователь)" value={reason} onChange={(e) => setReason(e.target.value)} /><p className="mt-2 text-xs text-pewter">Опубликованные объявления будут сняты с показа.</p></> : <p className="text-sm">Пользователь снова сможет входить и публиковать.</p>}
      </Modal>
      {modal === "bonus" ? <GiveBricks user={d} onClose={() => setModal(null)} onDone={u.reload} /> : null}
    </div>
  );
}
