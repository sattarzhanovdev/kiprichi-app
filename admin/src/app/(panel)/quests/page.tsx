"use client";
import { Crud } from "@/components/Crud";
import { PageHeader } from "@/components/ui";

const EVENTS: [string, string][] = [
  ["profile_completed", "Заполнил профиль"], ["favorite_added", "Добавил в избранное"], ["saved_search_created", "Сохранил поиск"],
  ["contact_author", "Связался с автором (с согласием)"], ["referral_qualified", "Приглашённый друг квалифицирован"],
  ["listing_published", "Объявление опубликовано"], ["lead_manual", "Ручной лид в CRM"], ["pdf_created", "PDF-презентация"],
  ["role_approved", "Роль подтверждена"], ["manual_review", "Ручная проверка"],
];

/** A-08: задания, вознаграждения и реферальная программа. */
export default function Quests() {
  return (
    <div className="space-y-10">
      <PageHeader title="Задания и награды" subtitle="Начисление — только через неизменяемый журнал; автозадания засчитываются сервером" />
      <Crud title="Задания" endpoint="/quests/" fields={[
        { key: "names", label: "Название", type: "i18n" }, { key: "description", label: "Описание", type: "i18n", list: false },
        { key: "trigger_event", label: "Событие", type: "select", options: EVENTS }, { key: "target", label: "Цель (раз)", type: "number", default: 1 },
        { key: "reward", label: "Награда", type: "number", default: 50 },
        { key: "audience", label: "Аудитория", type: "select", options: [["ALL", "Все"], ["B2C", "B2C"], ["REALTOR", "Риелторы"], ["AGENCY", "Агентства"]], default: "ALL" },
        { key: "kind", label: "Тип", type: "select", options: [["ONE_TIME", "Разовое"], ["REPEATABLE", "Повторяемое"], ["REFERRAL", "Реферальное"]], default: "ONE_TIME" },
        { key: "verification", label: "Проверка", type: "select", options: [["AUTO", "Авто"], ["MANUAL", "Вручную"]], default: "AUTO" },
        { key: "limits", label: "Ограничения", type: "obj", schema: [{ key: "per_account", label: "Раз на один аккаунт" }], list: false, default: { per_account: 1 } },
        { key: "status", label: "Статус", type: "select", options: [["ACTIVE", "Активно"], ["PAUSED", "Пауза"], ["ARCHIVED", "Архив"]], default: "ACTIVE" },
        { key: "icon", label: "Иконка", list: false, default: "star" }, { key: "sort", label: "Порядок", type: "number", list: false, default: 0 },
      ]} />
      <Crud title="Каталог вознаграждений" endpoint="/reward-items/" fields={[
        { key: "code", label: "Код" }, { key: "names", label: "Название", type: "i18n" }, { key: "description", label: "Описание", type: "i18n", list: false },
        { key: "cost", label: "Стоимость", type: "number" },
        { key: "kind", label: "Тип", type: "select", options: [["raise", "Поднятие"], ["highlight", "Выделение"], ["extra_listing", "Слот публикации"], ["analytics_report", "Аналитика"], ["partner_coupon", "Купон партнёра"]] },
        { key: "needs_target", label: "Нужен объект", type: "bool", default: false }, { key: "params", label: "Условия", type: "obj", schema: [{ key: "days", label: "Срок действия", suffix: "дней" }, { key: "qty", label: "Количество" }, { key: "discount", label: "Скидка, %" }, { key: "partner", label: "Партнёр", kind: "text" }], list: false, default: {} },
        { key: "is_active", label: "Активно", type: "bool" }, { key: "sort", label: "Порядок", type: "number", list: false, default: 0 },
      ]} />
    </div>
  );
}
