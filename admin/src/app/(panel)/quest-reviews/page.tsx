"use client";
import { Button, Empty, PageHeader, Spinner, Table, Td, toast } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDate, usePaged } from "@/lib/hooks";

/** Проверка ручных заданий (часть A-08). */
export default function QuestReviews() {
  const list = usePaged<any>("/quest-reviews/");
  const act = async (id: string, approve: boolean) => {
    try {
      await api("/quest-reviews/", { method: "POST", body: { id, approve } });
      toast(approve ? "Кирпичи начислены" : "Отклонено");
      list.setItems(list.items.filter((x) => x.id !== id));
    } catch (e: any) {
      toast(e.message);
    }
  };
  return (
    <div>
      <PageHeader title="Проверка заданий" subtitle="Задания с ручной проверкой: подтверждение → начисление через журнал" />
      {list.loading ? <Spinner /> : !list.items.length ? <Empty text="Нет заданий на проверке" /> : (
        <Table head={["Пользователь", "Задание", "Награда", "Подтверждение", "Отправлено", ""]}>
          {list.items.map((x) => (
            <tr key={x.id}>
              <Td>{x.account.name}<div className="text-xs text-pewter">{x.account.phone}</div></Td>
              <Td>{x.quest}</Td>
              <Td className="tabular">+{x.reward}</Td>
              <Td className="max-w-sm break-words">{/^https?:\/\//.test(x.proof) ? <a href={x.proof} target="_blank" rel="noreferrer" className="underline">{x.proof}</a> : x.proof}</Td>
              <Td>{fmtDate(x.updated_at)}</Td>
              <Td className="whitespace-nowrap"><div className="flex gap-2"><Button size="sm" onClick={() => act(x.id, true)}>Начислить</Button><Button size="sm" variant="danger" onClick={() => act(x.id, false)}>Отклонить</Button></div></Td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
