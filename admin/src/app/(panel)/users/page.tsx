"use client";
import Link from "next/link";
import { useState } from "react";

import { GiveBricks } from "@/components/GiveBricks";
import { Badge, Button, PageHeader, Spinner, Status, Table, Tabs, Td } from "@/components/ui";
import { fmtDate, usePaged } from "@/lib/hooks";

const ROLE: Record<string, string> = { REALTOR: "Риелтор", AGENCY: "Агентство", COMPANY: "Компания", DEVELOPER: "Застройщик" };

/** A-02: пользователи и организации. */
export default function Users() {
  const [filter, setFilter] = useState("");
  const [q, setQ] = useState("");
  const [bricks, setBricks] = useState<any>(null);
  const list = usePaged<any>("/users/", { filter, q });
  return (
    <div>
      <PageHeader title="Пользователи" subtitle={list.count !== null ? `Всего: ${list.count}` : undefined} actions={<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Телефон, имя, email" className="field w-72 px-3" />} />
      <Tabs value={filter} onChange={setFilter} items={[{ key: "", label: "Все" }, { key: "pro", label: "Профессионалы" }, { key: "blocked", label: "Заблокированные" }, { key: "staff", label: "Сотрудники" }]} />
      {list.loading && !list.items.length ? <Spinner /> : (
        <Table head={["Пользователь", "Город", "Роли", "Кирпичи", "Регистрация", "Статус", ""]} empty={!list.items.length}>
          {list.items.map((u) => (
            <tr key={u.id}>
              <Td><Link href={`/users/${u.id}`} className="font-medium transition-colors hover:text-ember-ink">{u.name || "Без имени"}</Link><div className="tabular text-xs text-pewter">{u.phone}</div></Td>
              <Td>{u.city || "—"}</Td>
              <Td><div className="flex flex-wrap gap-1">{u.roles.map((r: any) => <Badge key={r.type} tone={r.status === "APPROVED" ? "success" : "warning"}>{ROLE[r.type]}</Badge>)}{u.is_staff ? <Badge tone="dark">{u.staff_role}</Badge> : null}</div></Td>
              <Td className="tabular">{u.balance}</Td>
              <Td>{fmtDate(u.date_joined, false)}</Td>
              <Td>{u.is_blocked ? <Status s="BLOCKED" /> : u.deleted ? <Badge>Удалён</Badge> : <Status s="ACTIVE" />}</Td>
              <Td>{u.deleted ? null : <Button size="sm" variant="secondary" onClick={() => setBricks(u)}>Дать кирпичи</Button>}</Td>
            </tr>
          ))}
        </Table>
      )}
      {list.more ? <Button variant="secondary" className="mt-4" onClick={list.more}>Показать ещё</Button> : null}
      {bricks ? <GiveBricks user={bricks} onClose={() => setBricks(null)} onDone={list.reload} /> : null}
    </div>
  );
}
