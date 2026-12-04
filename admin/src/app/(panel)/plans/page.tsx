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
        { key: "prices", label: "Цены по периодам (мес → сом)", type: "json", default: { "1": 1500, "3": 4000, "12": 15000 }, render: (r) => Object.entries(r.prices).map(([k, v]) => `${k} мес: ${v}`).join(" · ") },
        { key: "limits", label: "Лимиты", type: "json", default: { listings: 25, reels: 10, pdf: 30, seats: 1, export: false }, render: (r) => `${r.limits.listings} объявл. · ${r.limits.seats} мест` },
        { key: "features", label: "Преимущества", type: "json", list: false, default: [] },
        { key: "sort", label: "Порядок", type: "number", default: 0, list: false }, { key: "is_active", label: "Активен", type: "bool" },
      ]} />
      <Crud title="Разовые услуги" endpoint="/products/" fields={[
        { key: "code", label: "Код" }, { key: "names", label: "Название", type: "i18n" }, { key: "description", label: "Описание", type: "i18n", list: false },
        { key: "price", label: "Цена", type: "number" }, { key: "currency", label: "Валюта", default: "KGS" },
        { key: "params", label: "Параметры", type: "json", default: { days: 7 } }, { key: "is_active", label: "Активна", type: "bool" },
      ]} />
    </div>
  );
}
