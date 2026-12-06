"use client";
import { useCab } from "@/components/Shell";
import { Avatar, Badge, Empty, ErrorBox, PageHeader, Spinner, Table, Td } from "@/components/ui";
import { ORG_ROLE, useApi } from "@/lib/hooks";

/** W-16: сотрудники организации и их роли. */
export default function Team() {
  const { isOrg, cabinet } = useCab();
  const team = useApi<any[]>(isOrg ? "/crm/team/" : null);
  if (!isOrg) return <Empty text="Команда есть только в кабинете агентства или компании" />;
  return (
    <div>
      <PageHeader title="Команда" subtitle={cabinet.title} />
      <ErrorBox error={team.error} />
      {!team.data ? <Spinner /> : (
        <Table head={["Сотрудник", "Роль", "Статус"]} empty={!team.data.length}>
          {team.data.map((m) => (
            <tr key={m.id}>
              <Td><div className="flex items-center gap-3"><Avatar name={m.name} size={32} /><span className="font-medium">{m.name || "Без имени"}</span></div></Td>
              <Td>{ORG_ROLE[m.role] || m.role}</Td>
              <Td><Badge tone={m.status === "ACTIVE" ? "success" : m.status === "INVITED" ? "warning" : "neutral"}>{{ ACTIVE: "Работает", INVITED: "Приглашён", DEACTIVATED: "Отключён" }[m.status as string] || m.status}</Badge></Td>
            </tr>
          ))}
        </Table>
      )}
      <p className="mt-3 text-sm text-graphite">Клиента можно передать коллеге из карточки клиента — кнопка «Передать коллеге». Согласие клиента для этого не нужно: данные остаются в организации.</p>
    </div>
  );
}
