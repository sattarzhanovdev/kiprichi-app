"use client";
import { useState } from "react";

import { api } from "@/lib/api";
import { useApi } from "@/lib/hooks";

import { AutoEditor, humanValue, ListEditor, MultiEditor, ObjectEditor, type ObjKey } from "./FieldEditors";
import { Badge, Button, ErrorBox, Input, Modal, Select, Spinner, Table, Td, Textarea, toast } from "./ui";

export type Field = {
  key: string;
  label: string;
  type?: "text" | "number" | "bool" | "i18n" | "select" | "textarea" | "obj" | "list" | "multi" | "auto";
  schema?: ObjKey[]; // для obj: подписанные поля объекта
  options?: [string, string][];
  list?: boolean; // показывать в таблице
  render?: (row: any) => React.ReactNode;
  default?: any;
};

function showValue(f: Field, row: any) {
  if (f.render) return f.render(row);
  const v = row[f.key];
  if (f.type === "bool") return v ? <Badge tone="success">да</Badge> : <Badge>нет</Badge>;
  if (f.type === "i18n") return v?.ru ?? "";
  if (f.type === "obj" || f.type === "auto" || f.type === "list") return <span className="text-graphite">{humanValue(v, f.schema)}</span>;
  if (f.type === "multi") return (Array.isArray(v) ? v : []).map((x: string) => f.options?.find((o) => o[0] === x)?.[1] ?? x).join(", ");
  if (f.type === "select") return f.options?.find((o) => o[0] === String(v))?.[1] ?? v;
  return String(v ?? "");
}

/** Универсальный CRUD над ModelViewSet админ-API: список, создание, редактирование, удаление. */
export function Crud({ endpoint, fields, title, params, defaults }: { endpoint: string; fields: Field[]; title?: string; params?: Record<string, any>; defaults?: Record<string, any> }) {
  const list = useApi<any[]>(endpoint, params);
  const [edit, setEdit] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<any>(null);

  const open = (row?: any) => {
    setError(null);
    if (row) {
      setEdit({ ...row });
    } else {
      const v: any = { ...(defaults || {}) };
      fields.forEach((f) => {
        if (v[f.key] === undefined) v[f.key] = f.default !== undefined && typeof f.default === "object" ? structuredClone(f.default) : f.type === "i18n" ? { ru: "", ky: "", en: "" } : f.type === "bool" ? (f.default ?? true) : f.default ?? "";
      });
      setEdit(v);
    }
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const body: any = { ...edit };
      for (const f of fields) {
        if (f.type === "list" && Array.isArray(body[f.key])) body[f.key] = body[f.key].map((x: string) => x.trim()).filter(Boolean);
        if (f.type === "number" && body[f.key] !== "") body[f.key] = Number(body[f.key]);
      }
      delete body.created_at;
      delete body.updated_at;
      if (edit.id) await api(`${endpoint}${edit.id}/`, { method: "PATCH", body });
      else await api(endpoint, { method: "POST", body });
      toast("Сохранено");
      setEdit(null);
      list.reload();
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row: any) => {
    if (!confirm("Удалить запись? Действие попадёт в журнал аудита.")) return;
    try {
      await api(`${endpoint}${row.id}/`, { method: "DELETE" });
      list.reload();
    } catch (e: any) {
      toast(e.message);
    }
  };

  const cols = fields.filter((f) => f.list !== false);
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        {title ? <h2 className="text-[17px] font-semibold">{title}</h2> : <span />}
        <Button size="sm" onClick={() => open()}>Добавить</Button>
      </div>
      <ErrorBox error={list.error} />
      {list.loading && !list.data ? <Spinner /> : (
        <Table head={[...cols.map((c) => c.label), ""]} empty={!list.data?.length}>
          {(list.data || []).map((row) => (
            <tr key={row.id}>
              {cols.map((c) => <Td key={c.key}>{showValue(c, row)}</Td>)}
              <Td className="whitespace-nowrap text-right">
                <Button size="sm" variant="ghost" onClick={() => open(row)}>Изменить</Button>
                <Button size="sm" variant="ghost" className="text-danger hover:!bg-danger-tint hover:!text-danger" onClick={() => remove(row)}>Удалить</Button>
              </Td>
            </tr>
          ))}
        </Table>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Редактирование" : "Новая запись"} wide footer={<><Button variant="secondary" onClick={() => setEdit(null)}>Отмена</Button><Button onClick={save} loading={saving}>Сохранить</Button></>}>
        <ErrorBox error={error} />
        {edit ? (
          <div className="grid grid-cols-2 gap-4">
            {fields.map((f) => {
              const v = edit[f.key];
              const set = (val: any) => setEdit({ ...edit, [f.key]: val });
              if (f.type === "bool") return <label key={f.key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!v} onChange={(e) => set(e.target.checked)} className="h-4 w-4 accent-ember" />{f.label}</label>;
              if (f.type === "select") return <Select key={f.key} label={f.label} value={v ?? ""} onChange={(e) => set(e.target.value)} options={f.options || []} />;
              if (f.type === "obj") return <div key={f.key} className="col-span-2"><ObjectEditor label={f.label} value={v} schema={f.schema || []} onChange={set} /></div>;
              if (f.type === "list") return <div key={f.key} className="col-span-2"><ListEditor label={f.label} value={v} onChange={set} /></div>;
              if (f.type === "multi") return <div key={f.key} className="col-span-2"><MultiEditor label={f.label} value={v} options={f.options || []} onChange={set} /></div>;
              if (f.type === "auto") return <div key={f.key} className="col-span-2"><AutoEditor label={f.label} value={v} onChange={set} /></div>;
              if (f.type === "textarea") return <div key={f.key} className="col-span-2"><Textarea label={f.label} value={v ?? ""} onChange={(e) => set(e.target.value)} /></div>;
              if (f.type === "i18n") {
                const val = v || {};
                return (
                  <div key={f.key} className="col-span-2 grid grid-cols-3 gap-2">
                    {["ru", "ky", "en"].map((l) => <Input key={l} label={`${f.label} · ${l.toUpperCase()}`} value={val[l] ?? ""} onChange={(e) => set({ ...val, [l]: e.target.value })} />)}
                  </div>
                );
              }
              return <Input key={f.key} label={f.label} type={f.type === "number" ? "number" : "text"} value={v ?? ""} onChange={(e) => set(e.target.value)} />;
            })}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
