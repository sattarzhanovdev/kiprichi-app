"use client";
import { useState } from "react";

import { Crud } from "@/components/Crud";
import { PageHeader, Tabs } from "@/components/ui";

/** A-13: контент приложения — онбординг, блоки главной, FAQ, юридические документы с версиями. */
export default function Content() {
  const [kind, setKind] = useState("HOME_BLOCK");
  return (
    <div>
      <PageHeader title="Контент приложения" subtitle="Порядок и видимость блоков главной, онбординг, FAQ и документы" />
      <Tabs value={kind} onChange={setKind} items={[{ key: "HOME_BLOCK", label: "Блоки главной" }, { key: "ONBOARDING", label: "Онбординг" }, { key: "BANNER", label: "Баннеры" }, { key: "FAQ", label: "FAQ" }, { key: "LEGAL", label: "Документы" }]} />
      <Crud key={kind} endpoint="/content/" params={{ kind }} defaults={{ kind }} fields={[
        { key: "code", label: "Код" }, { key: "title", label: "Заголовок", type: "i18n" }, { key: "body", label: "Текст", type: "i18n", list: kind !== "HOME_BLOCK" },
        { key: "payload", label: "Дополнительно", type: "auto", list: false, default: {} }, { key: "version", label: "Версия", default: "1.0", list: kind === "LEGAL" },
        { key: "sort", label: "Порядок", type: "number", default: 0 }, { key: "is_active", label: "Показывать", type: "bool" },
      ]} />
    </div>
  );
}
