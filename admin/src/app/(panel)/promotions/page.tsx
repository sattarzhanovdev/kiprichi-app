"use client";
import { Badge, PageHeader, Spinner, Table, Td } from "@/components/ui";
import { fmtDate, usePaged } from "@/lib/hooks";

const KIND: Record<string, string> = { RAISE: "Поднятие", HIGHLIGHT: "Выделение", ADS: "Реклама" };

/** A-11: продвижение и реклама. */
export default function Promotions() {
  const list = usePaged<any>("/promotions/");
  return (
    <div>
      <PageHeader title="Продвижение" subtitle="Платные и бонусные продвижения объявлений" />
      {list.loading ? <Spinner /> : (
        <Table head={["Объявление", "Тип", "Оплата", "Начало", "Конец", "Статус"]} empty={!list.items.length}>
          {list.items.map((p) => (
            <tr key={p.id}>
              <Td>{p.listing.title}</Td><Td><Badge>{KIND[p.kind]}</Badge></Td>
              <Td>{p.paid_with === "BONUS" ? <Badge tone="ember">Кирпичи</Badge> : <Badge>Деньги</Badge>}</Td>
              <Td>{fmtDate(p.starts_at)}</Td><Td>{fmtDate(p.ends_at)}</Td>
              <Td>{p.active ? <Badge tone="success">Активно</Badge> : <Badge>Завершено</Badge>}</Td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
