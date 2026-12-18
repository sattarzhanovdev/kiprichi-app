/** Русские названия для служебных кодов, чтобы в админке не было «программистских» слов. */
export const ACTIONS: Record<string, string> = {
  "cabinet.switch": "Переключил кабинет", "listing.approve": "Опубликовал объявление", "listing.reject": "Отклонил объявление",
  "listing.submit": "Отправил объявление на проверку", "listing.block": "Заблокировал объявление", "listing.archive": "Снял объявление",
  "listing.hide": "Скрыл объявление", "listing.restore": "Вернул объявление в публикацию",
  "pd.view_account": "Открыл личные данные пользователя", "pd.view_document": "Открыл документ заявителя", "pd.view_contact": "Открыл контакт клиента", "pd.export": "Выгрузил личные данные",
  "property.create": "Добавил объект в CRM", "property.delete": "Удалил объект из CRM", "property.update": "Изменил объект в CRM",
  "admin.login": "Вошёл в админку", "admin.login_failed": "Неудачная попытка входа",
  "role.approve": "Подтвердил роль", "role.reject": "Отклонил заявку на роль", "role.submit": "Подал заявку на роль",
  "order.paid": "Оплатил заказ", "order.create": "Создал заказ", "order.refund": "Оформил возврат",
  "reel.approve": "Одобрил Reels", "reel.reject": "Отклонил Reels", "lead.stage": "Сменил этап лида",
  "contentblock.update": "Изменил контент", "contentblock.create": "Добавил контент", "complaint.take": "Взял жалобу в работу",
  "complaint.resolve": "Закрыл жалобу", "complaint.reject": "Отклонил жалобу", "user.block": "Заблокировал пользователя", "user.unblock": "Разблокировал пользователя",
  "ledger.adjust": "Скорректировал баланс кирпичей", "quest.review": "Проверил задание", "broadcast.send": "Сделал рассылку",
  "config.update": "Изменил настройку", "plan.update": "Изменил тариф",
};
export const ENTITIES: Record<string, string> = {
  ContentBlock: "Контент", Reel: "Reels", Listing: "Объявление", Order: "Заказ", Complaint: "Жалоба", Contact: "Клиент CRM",
  Account: "Пользователь", RoleProfile: "Профиль роли", Lead: "Лид", Property: "Объект CRM", ConfigKey: "Настройка", Plan: "Тариф",
};
export const FIELD: Record<string, string> = {
  status: "Статус", stage: "Этап", key: "Кабинет", price: "Цена", title: "Заголовок", is_blocked: "Заблокирован", comment: "Комментарий",
  reason: "Причина", amount: "Сумма", value: "Значение", is_active: "Активно", names: "Название", balance: "Баланс",
};
export const VALUES: Record<string, string> = {
  NEW: "Новая", IN_PROGRESS: "В работе", RESOLVED: "Решена", REJECTED: "Отклонено", PUBLISHED: "Опубликовано", PENDING: "На проверке",
  DRAFT: "Черновик", ARCHIVED: "В архиве", BLOCKED: "Заблокировано", SOLD: "Продано", APPROVED: "Подтверждено", PAID: "Оплачен",
  FIRST_CONTACT: "Первый контакт", VIEWING: "Показ", NEGOTIATION: "Переговоры", WON: "Сделка", LOST: "Проигран", b2c: "Личный",
  ACTIVE: "Активно", RESERVED: "Бронь", RENTED: "Сдано", EXPIRED: "Истекло", REFUNDED: "Возврат", CANCELLED: "Отменён", FAILED: "Ошибка",
  SALE: "Продажа", RENT: "Аренда", REALTOR: "Риелтор", AGENCY: "Агентство", DEVELOPER: "Застройщик", OWNER: "Собственник", PRIVATE: "Частное лицо",
  true: "да", false: "нет",
};

export const ru = (map: Record<string, string>, v: any) => (v === null || v === undefined || v === "" ? "—" : map[String(v)] ?? String(v));

export function humanize(v: any): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "string" && v.startsWith("org:")) return "Кабинет агентства";
  if (typeof v === "object") return Array.isArray(v) ? v.map(humanize).join(", ") : Object.entries(v).map(([k, x]) => `${FIELD[k] ?? k}: ${humanize(x)}`).join(" · ");
  return ru(VALUES, v);
}

/** Изменения «было → стало» по полям. */
export function changes(before: any, after: any): { field: string; from: string; to: string }[] {
  const keys = Array.from(new Set([...Object.keys(before || {}), ...Object.keys(after || {})]));
  return keys.map((k) => ({ field: FIELD[k] ?? k, from: humanize(before?.[k]), to: humanize(after?.[k]) }));
}

export const STAGE: Record<string, [string, "warning" | "ember" | "success" | "neutral"]> = {
  NEW: ["Новый", "warning"], FIRST_CONTACT: ["Первый контакт", "ember"], VIEWING: ["Показ", "ember"],
  NEGOTIATION: ["Переговоры", "ember"], WON: ["Сделка", "success"], LOST: ["Проигран", "neutral"],
};

/** Виды операций с кирпичами. */
export const LEDGER_KIND: Record<string, string> = {
  TASK: "Задание", REFERRAL: "Приглашение", PROMO: "Акция", COMPENSATION: "Компенсация", SPEND: "Трата",
  REFUND: "Возврат", REVERSAL: "Отмена операции", EXPIRE: "Сгорание", TOPUP: "Пополнение",
};
export const ORG_ROLE: Record<string, string> = {
  OWNER: "Владелец", MANAGER: "Руководитель", REALTOR: "Риелтор", ASSISTANT: "Ассистент", OBSERVER: "Наблюдатель",
};
export const STAFF_ROLE: Record<string, string> = {
  SUPERADMIN: "Суперадмин", MODERATOR: "Модератор", SENIOR_MODERATOR: "Старший модератор", FINANCE: "Финансы", CONTENT: "Контент", SUPPORT: "Поддержка",
};

export function plural(n: number, [one, few, many]: [string, string, string]) {
  const a = Math.abs(n) % 100, b = a % 10;
  return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many;
}
