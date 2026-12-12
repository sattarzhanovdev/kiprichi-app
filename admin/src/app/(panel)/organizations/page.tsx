"use client";
import Link from "next/link";
import { Badge, PageHeader, Spinner, Status, Table, Td } from "@/components/ui";
import { fmtDate, usePaged } from "@/lib/hooks";

const TYPE: Record<string, string> = { AGENCY: "Агентство", COMPANY: "Компания", DEVELOPER: "Застройщик" };

export default function Organizations() {
  const list = usePaged<any>("/organizations/");
  return (
    <div>
      <PageHeader title="Организации" subtitle="Агентства, риелторские компании и застройщики — нажмите на название, чтобы открыть карточку" />
      {list.loading ? <Spinner /> : (
        <Table head={["Название", "Тип", "ИНН", "Телефон", "Сотрудников", "Проверка", "Создана"]} empty={!list.items.length}>
          {list.items.map((o) => (
            <tr key={o.id}>
              <Td><Link href={`/organizations/${o.id}`} className="font-medium text-ember-ink transition-opacity hover:opacity-75">{o.name}</Link></Td><Td><Badge>{TYPE[o.type]}</Badge></Td><Td className="tabular">{o.inn}</Td>
              <Td className="tabular">{o.phone}</Td><Td className="tabular">{o.members}</Td><Td><Status s={o.verification_status} /></Td><Td>{fmtDate(o.created_at, false)}</Td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
