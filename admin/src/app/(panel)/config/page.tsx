"use client";
import { Crud } from "@/components/Crud";
import { Badge, PageHeader } from "@/components/ui";

const TITLES: Record<string, string> = {
  consent_version: "Версия согласия на обработку данных", features: "Включённые разделы приложения", latest_app_version: "Последняя версия приложения",
  listing_ttl_days: "Срок жизни объявления, дней", maintenance: "Технические работы", media_limits: "Ограничения на фото и видео",
  min_app_version: "Минимальная версия приложения", min_listing_photos: "Минимум фото в объявлении", private_free_listings: "Бесплатных объявлений для частных лиц",
  pro_free_listings: "Бесплатных объявлений для риелторов", referral_rewards: "Награда за приглашение друга", show_phone_to_guest: "Показывать телефон без входа",
  significant_price_change_pct: "Заметное изменение цены, %", support_phone: "Телефон поддержки", usd_kgs_rate: "Курс доллара, сом",
};

/** A-16: настройки платформы — читаются сервером и приложением без релиза. */
export default function Config() {
  return (
    <div>
      <PageHeader title="Настройки платформы" subtitle="Изменения вступают в силу сразу, без обновления приложения. Важные настройки отмечены." />
      <Crud endpoint="/config/" fields={[
        { key: "key", label: "Настройка", render: (r) => <span className="font-medium">{TITLES[r.key] || r.description || r.key} {r.critical ? <Badge tone="warning">важная</Badge> : null}</span> },
        { key: "value", label: "Значение", type: "auto" },
        { key: "description", label: "Пояснение", type: "textarea", list: false },
        { key: "critical", label: "Важная настройка", type: "bool", default: false, list: false },
      ]} />
    </div>
  );
}
