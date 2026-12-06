"use client";
import { Crud } from "@/components/Crud";
import { PageHeader } from "@/components/ui";

/** A-07: тарифы и лимиты, разовые услуги. Цены — из конфигурации, не из кода. */
export default function Plans() {
  return (
    <div className="space-y-10">
      <PageHeader title="Тарифы и услуги" subtitle="Изменение цены создаёт запись в аудите; оплаченные заказы сохраняют свою цену" />
      <Crud title="Тарифы (подписки)" endpoint="/plans/" fields={[
        { key: "code", label: "Код" }, { key: "names", label: "Название", type: "i18n" },
        { key: "prices", label: "Цена за период, сом", type: "obj", schema: [{ key: "1", label: "1 месяц" }, { key: "3", label: "3 месяца" }, { key: "6", label: "6 месяцев" }, { key: "12", label: "12 месяцев" }], default: { "1": 1500, "3": 4000, "12": 15000 }, render: (r) => Object.entries(r.prices || {}).map(([k, v]) => `${k} мес — ${Number(v).toLocaleString("ru")} сом`).join(" · ") },
        { key: "limits", label: "Что входит в тариф", type: "obj", schema: [{ key: "listings", label: "Объявлений" }, { key: "reels", label: "Reels в месяц" }, { key: "pdf", label: "PDF-презентаций" }, { key: "seats", label: "Сотрудников" }, { key: "export", label: "Выгрузка в Excel", kind: "bool" }], default: { listings: 25, reels: 10, pdf: 30, seats: 1, export: false }, render: (r) => `${r.limits.listings} объявл. · ${r.limits.seats} мест` },
        { key: "features", label: "Преимущества (видит клиент)", type: "list", list: false, default: [] },
        { key: "sort", label: "Порядок", type: "number", default: 0, list: false }, { key: "is_active", label: "Активен", type: "bool" },
      ]} />
      <Crud title="Разовые услуги" endpoint="/products/" fields={[
        { key: "code", label: "Код" }, { key: "names", label: "Название", type: "i18n" }, { key: "description", label: "Описание", type: "i18n", list: false },
        { key: "price", label: "Цена", type: "number" }, { key: "currency", label: "Валюта", default: "KGS" },
        { key: "params", label: "Условия услуги", type: "obj", schema: [{ key: "days", label: "Срок действия", suffix: "дней" }, { key: "qty", label: "Количество" }], default: { days: 7 } }, { key: "is_active", label: "Активна", type: "bool" },
      ]} />
    </div>
  );
}
