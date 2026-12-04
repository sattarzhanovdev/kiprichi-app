"use client";
import { Crud } from "@/components/Crud";
import { Badge, PageHeader } from "@/components/ui";

/** A-16: конфигурация платформы (ConfigKey): курс, лимиты, техработы, минимальная версия, feature flags. */
export default function Config() {
  return (
    <div>
      <PageHeader title="Конфигурация" subtitle="Значения читаются backend и приложением без релиза. Критичные ключи отмечены." />
      <Crud endpoint="/config/" fields={[
        { key: "key", label: "Ключ", render: (r) => <span className="font-mono text-xs">{r.key} {r.critical ? <Badge tone="warning">критичный</Badge> : null}</span> },
        { key: "value", label: "Значение", type: "json" },
        { key: "description", label: "Описание", type: "textarea" },
        { key: "critical", label: "Критичный", type: "bool", default: false, list: false },
      ]} />
    </div>
  );
}
