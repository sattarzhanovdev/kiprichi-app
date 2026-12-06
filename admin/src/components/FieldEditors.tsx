"use client";
/** Простые редакторы составных значений: вместо «сырого» JSON — подписанные поля, списки и галочки. */
import { useState } from "react";

export type ObjKey = { key: string; label: string; kind?: "number" | "bool" | "text"; suffix?: string };

/** Русские подписи для известных ключей настроек — чтобы в форме не было латинских кодов. */
export const KEY_LABELS: Record<string, string> = {
  reels: "Reels", map: "Карта", realtor_request: "Заявки риелторам", enabled: "Включено", message: "Сообщение",
  photos_max: "Фото в объявлении, макс.", video_max_sec: "Длина видео, сек", photo_max_mb: "Размер фото, МБ", video_max_mb: "Размер видео, МБ",
  referrer: "Пригласившему, кирпичей", referee: "Приглашённому, кирпичей", icon: "Иконка", days: "Дней", qty: "Количество",
  per_account: "Раз на один аккаунт", min: "Минимум", max: "Максимум", listings: "Объявлений", pdf: "PDF-презентаций", seats: "Сотрудников",
  export: "Выгрузка в Excel", url: "Ссылка", image: "Картинка", color: "Цвет", partner: "Партнёр", discount: "Скидка, %",
};

export const labelFor = (k: string) => KEY_LABELS[k] ?? k;

function fmt(v: any): string {
  if (v === true) return "да";
  if (v === false) return "нет";
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "number") return v.toLocaleString("ru");
  if (Array.isArray(v)) return v.map(fmt).join(", ");
  if (typeof v === "object") return Object.entries(v).map(([k, x]) => `${labelFor(k)}: ${fmt(x)}`).join(" · ");
  return String(v);
}

/** Человекочитаемое значение для таблиц. */
export function humanValue(v: any, schema?: ObjKey[]) {
  if (schema && v && typeof v === "object" && !Array.isArray(v)) {
    const known = schema.filter((s) => v[s.key] !== undefined).map((s) => `${s.label}: ${fmt(v[s.key])}${s.suffix && typeof v[s.key] === "number" ? ` ${s.suffix}` : ""}`);
    return known.join(" · ") || "—";
  }
  return fmt(v);
}

const box = "h-9 w-full rounded-lg border border-[#d9dde5] bg-white px-3 text-sm outline-none placeholder:text-steel focus:border-ember";

function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex h-10 cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-[#ff5900]" />
      {label}
    </label>
  );
}

function Scalar({ value, kind, onChange, label, suffix }: { value: any; kind: "number" | "bool" | "text"; onChange: (v: any) => void; label: string; suffix?: string }) {
  if (kind === "bool") return <Toggle value={value} onChange={onChange} label={label} />;
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-graphite">{label}{suffix ? `, ${suffix}` : ""}</span>
      <input className={box} type={kind === "number" ? "number" : "text"} value={value ?? ""}
        onChange={(e) => onChange(kind === "number" ? (e.target.value === "" ? undefined : Number(e.target.value)) : e.target.value)} />
    </label>
  );
}

const kindOf = (v: any): "number" | "bool" | "text" => (typeof v === "boolean" ? "bool" : typeof v === "number" ? "number" : "text");

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <div className="rounded-xl border border-[#e3e6ec] bg-[#fafbfc] p-3">{children}</div>
    </div>
  );
}

/** Объект с заранее известными полями (например, лимиты тарифа). Неизвестные ключи сохраняются как есть. */
export function ObjectEditor({ label, value, schema, onChange }: { label: string; value: any; schema: ObjKey[]; onChange: (v: any) => void }) {
  const v = value && typeof value === "object" ? value : {};
  const set = (k: string, x: any) => {
    const next = { ...v };
    if (x === undefined) delete next[k];
    else next[k] = x;
    onChange(next);
  };
  return (
    <Group label={label}>
      <div className="grid grid-cols-3 gap-3">
        {schema.map((s) => <Scalar key={s.key} label={s.label} suffix={s.suffix} kind={s.kind || "number"} value={v[s.key]} onChange={(x) => set(s.key, x)} />)}
      </div>
    </Group>
  );
}

/** Список строк: каждая строка — отдельное поле, кнопки «добавить» и «убрать». */
export function ListEditor({ label, value, onChange, placeholder }: { label: string; value: any; onChange: (v: string[]) => void; placeholder?: string }) {
  const items: string[] = Array.isArray(value) ? value.map(String) : [];
  return (
    <Group label={label}>
      <div className="space-y-2">
        {items.map((it, i) => (
          <div key={i} className="flex gap-2">
            <input className={box} value={it} placeholder={placeholder} onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))} />
            <button type="button" className="h-10 shrink-0 rounded-card px-3 text-sm text-danger hover:bg-fog" onClick={() => onChange(items.filter((_, j) => j !== i))}>Убрать</button>
          </div>
        ))}
        <button type="button" className="text-sm font-medium text-[#ff5900]" onClick={() => onChange([...items, ""])}>+ Добавить пункт</button>
      </div>
    </Group>
  );
}

/** Выбор нескольких значений галочками. */
export function MultiEditor({ label, value, options, onChange }: { label: string; value: any; options: [string, string][]; onChange: (v: string[]) => void }) {
  const sel: string[] = Array.isArray(value) ? value : [];
  return (
    <Group label={label}>
      <div className="flex flex-wrap gap-x-6">
        {options.map(([k, l]) => <Toggle key={k} label={l} value={sel.includes(k)} onChange={(on) => onChange(on ? [...sel, k] : sel.filter((x) => x !== k))} />)}
      </div>
    </Group>
  );
}

/** Значение произвольной формы (настройки): подбирает простой редактор по типу текущего значения. */
export function AutoEditor({ label, value, onChange }: { label: string; value: any; onChange: (v: any) => void }) {
  const [newKey, setNewKey] = useState("");
  if (Array.isArray(value)) return <ListEditor label={label} value={value} onChange={onChange} />;
  if (value && typeof value === "object") {
    const keys = Object.keys(value);
    return (
      <Group label={label}>
        {keys.length ? (
          <div className="grid grid-cols-2 gap-3">
            {keys.map((k) => (
              <div key={k} className="flex items-end gap-1">
                <div className="flex-1">
                  <Scalar label={labelFor(k)} kind={kindOf(value[k])} value={value[k]} onChange={(x) => onChange({ ...value, [k]: x ?? (kindOf(value[k]) === "number" ? 0 : x) })} />
                </div>
                <button type="button" title="Убрать" className="h-10 rounded-card px-2 text-sm text-steel hover:text-danger" onClick={() => { const n = { ...value }; delete n[k]; onChange(n); }}>×</button>
              </div>
            ))}
          </div>
        ) : <p className="text-sm text-steel">Дополнительных данных нет.</p>}
        <div className="mt-3 flex gap-2">
          <input className={box} placeholder="Название нового поля" value={newKey} onChange={(e) => setNewKey(e.target.value)} />
          <button type="button" disabled={!newKey.trim()} className="h-10 shrink-0 rounded-card px-3 text-sm font-medium text-[#ff5900] disabled:opacity-40"
            onClick={() => { onChange({ ...value, [newKey.trim()]: "" }); setNewKey(""); }}>Добавить</button>
        </div>
      </Group>
    );
  }
  return <Scalar label={label} kind={kindOf(value)} value={value} onChange={(x) => onChange(x ?? 0)} />;
}
