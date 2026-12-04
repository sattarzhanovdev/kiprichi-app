"use client";
import { useState } from "react";

import { Badge, Button, ErrorBox, Input, Modal, PageHeader, Select, Spinner, Table, Td, toast } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDate, useApi } from "@/lib/hooks";

const ROLES: [string, string][] = [["MODERATOR", "Модератор"], ["SENIOR_MODERATOR", "Старший модератор"], ["FINANCE", "Финансист"], ["CONTENT", "Контент-менеджер"], ["SUPPORT", "Поддержка"], ["SUPERADMIN", "Суперадмин"]];

/** A-14: сотрудники админки и права (вход — пароль + код). */
export default function Staff() {
  const list = useApi<any[]>("/staff/");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ phone: "", name: "", staff_role: "MODERATOR", password: "" });
  const [error, setError] = useState<any>(null);
  const create = async () => {
    try {
      await api("/staff/", { method: "POST", body: f });
      toast("Сотрудник добавлен");
      setOpen(false);
      list.reload();
    } catch (e) {
      setError(e);
    }
  };
  return (
    <div>
      <PageHeader title="Сотрудники" subtitle="Роли определяют доступ к разделам админки" actions={<Button onClick={() => { setError(null); setOpen(true); }}>Добавить сотрудника</Button>} />
      {list.loading ? <Spinner /> : (
        <Table head={["Сотрудник", "Роль", "Права", "Последний вход"]} empty={!list.data?.length}>
          {(list.data || []).map((s) => (
            <tr key={s.id}>
              <Td className="font-medium">{s.name}<div className="tabular text-xs text-pewter">{s.phone}</div></Td>
              <Td><Badge tone="dark">{ROLES.find((r) => r[0] === s.role)?.[1] || s.role}</Badge></Td>
              <Td><div className="flex flex-wrap gap-1">{s.permissions.map((p: string) => <Badge key={p}>{p === "*" ? "всё" : p}</Badge>)}</div></Td>
              <Td>{fmtDate(s.last_login)}</Td>
            </tr>
          ))}
        </Table>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Новый сотрудник" footer={<Button onClick={create} disabled={!f.phone || f.password.length < 8}>Создать</Button>}>
        <ErrorBox error={error} />
        <div className="space-y-3">
          <Input label="Телефон" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="+996…" />
          <Input label="Имя" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <Select label="Роль" value={f.staff_role} onChange={(e) => setF({ ...f, staff_role: e.target.value })} options={ROLES} />
          <Input label="Пароль (мин. 8 символов)" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        </div>
      </Modal>
    </div>
  );
}
