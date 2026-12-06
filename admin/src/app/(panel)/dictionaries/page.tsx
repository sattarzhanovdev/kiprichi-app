"use client";
import { useState } from "react";

import { Crud } from "@/components/Crud";
import { PageHeader, Select, Tabs } from "@/components/ui";
import { useApi } from "@/lib/hooks";

const KINDS: [string, string][] = [["complaint_reason", "Причины жалоб"], ["reject_reason", "Причины отказа модерации"], ["lost_reason", "Причины проигрыша лида"], ["document_type", "Типы документов"], ["amenity", "Удобства"]];
const TYPES: [string, string][] = ["int", "decimal", "bool", "enum", "multienum", "text", "date"].map((t) => [t, t]);

/** A-06: справочники — города, районы, категории, параметры (динамические формы 8.3), словари. */
export default function Dictionaries() {
  const [tab, setTab] = useState<"geo" | "categories" | "attributes" | "dict">("categories");
  const cities = useApi<any[]>("/dict/cities/");
  const cats = useApi<any[]>("/dict/categories/");
  const [city, setCity] = useState("");
  const [cat, setCat] = useState("");
  const [attr, setAttr] = useState("");
  const [kind, setKind] = useState("complaint_reason");
  const attrs = useApi<any[]>(cat ? "/dict/attributes/" : null, { category: cat });
  return (
    <div>
      <PageHeader title="Справочники" subtitle="Изменения применяются в приложении без релиза" />
      <Tabs value={tab} onChange={setTab} items={[{ key: "categories", label: "Категории" }, { key: "attributes", label: "Параметры категорий" }, { key: "geo", label: "Города и районы" }, { key: "dict", label: "Словари" }]} />
      {tab === "categories" ? (
        <Crud endpoint="/dict/categories/" fields={[
          { key: "code", label: "Код" }, { key: "names", label: "Название", type: "i18n" },
          { key: "deal_types", label: "Типы сделок", type: "multi", options: [["SALE", "Продажа"], ["RENT", "Аренда"]], default: ["SALE", "RENT"] }, { key: "icon", label: "Иконка" },
          { key: "sort", label: "Порядок", type: "number", default: 0 }, { key: "is_active", label: "Активна", type: "bool" },
        ]} />
      ) : null}
      {tab === "attributes" ? (
        <div>
          <div className="mb-4 w-72"><Select label="Категория" value={cat} onChange={(e) => setCat(e.target.value)} options={[["", "Выберите…"], ...((cats.data || []).map((c) => [c.id, c.names?.ru || c.code]) as [string, string][])]} /></div>
          {cat ? (
            <>
              <Crud endpoint="/dict/attributes/" params={{ category: cat }} defaults={{ category: cat }} fields={[
                { key: "code", label: "Код" }, { key: "names", label: "Название", type: "i18n" },
                { key: "type", label: "Тип", type: "select", options: TYPES }, { key: "unit", label: "Ед." },
                { key: "required", label: "Обязательное", type: "bool", default: false }, { key: "filterable", label: "В фильтрах", type: "bool", default: false },
                { key: "public", label: "Публичное", type: "bool", default: true }, { key: "key", label: "Ключевое", type: "bool", default: false },
                { key: "validation", label: "Допустимые значения", type: "obj", schema: [{ key: "min", label: "Минимум" }, { key: "max", label: "Максимум" }], list: false, default: {} }, { key: "sort", label: "Порядок", type: "number", default: 0 },
              ]} />
              <div className="mt-8 mb-4 w-72"><Select label="Варианты значений для параметра" value={attr} onChange={(e) => setAttr(e.target.value)} options={[["", "Выберите enum-параметр…"], ...((attrs.data || []).filter((a) => a.type.includes("enum")).map((a) => [a.id, a.names?.ru || a.code]) as [string, string][])]} /></div>
              {attr ? <Crud endpoint="/dict/options/" params={{ attribute: attr }} defaults={{ attribute: attr }} fields={[{ key: "code", label: "Код" }, { key: "names", label: "Название", type: "i18n" }, { key: "sort", label: "Порядок", type: "number", default: 0 }]} /> : null}
            </>
          ) : null}
        </div>
      ) : null}
      {tab === "geo" ? (
        <div className="space-y-10">
          <Crud title="Города" endpoint="/dict/cities/" fields={[
            { key: "name_ru", label: "Название RU" }, { key: "name_ky", label: "KY" }, { key: "name_en", label: "EN" }, { key: "slug", label: "Slug" },
            { key: "lat", label: "Широта", type: "number", list: false }, { key: "lng", label: "Долгота", type: "number", list: false },
            { key: "sort", label: "Порядок", type: "number", default: 0 }, { key: "is_active", label: "Активен", type: "bool" },
          ]} />
          <div>
            <div className="mb-3 w-72"><Select label="Районы города" value={city} onChange={(e) => setCity(e.target.value)} options={[["", "Выберите город…"], ...((cities.data || []).map((c) => [c.id, c.name_ru]) as [string, string][])]} /></div>
            {city ? <Crud endpoint="/dict/districts/" params={{ city }} defaults={{ city }} fields={[
              { key: "name_ru", label: "Название RU" }, { key: "name_ky", label: "KY" }, { key: "name_en", label: "EN" }, { key: "slug", label: "Slug" },
              { key: "lat", label: "Широта", type: "number", list: false }, { key: "lng", label: "Долгота", type: "number", list: false },
              { key: "sort", label: "Порядок", type: "number", default: 0 }, { key: "is_active", label: "Активен", type: "bool" },
            ]} /> : null}
          </div>
        </div>
      ) : null}
      {tab === "dict" ? (
        <div>
          <div className="mb-4 w-72"><Select label="Словарь" value={kind} onChange={(e) => setKind(e.target.value)} options={KINDS} /></div>
          <Crud endpoint="/dict/dictionaries/" params={{ kind }} defaults={{ kind }} fields={[{ key: "code", label: "Код" }, { key: "names", label: "Название", type: "i18n" }, { key: "sort", label: "Порядок", type: "number", default: 0 }, { key: "is_active", label: "Активно", type: "bool" }]} />
        </div>
      ) : null}
    </div>
  );
}
