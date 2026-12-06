"use client";
import { useEffect, useState } from "react";

import { patch, post } from "@/lib/api";
import { useApi } from "@/lib/hooks";

import { Button, Input, Modal, Select, Textarea, toast } from "./ui";

const EMPTY = { name: "", phone: "", legal_basis: "CONSENT_VERBAL", notes: "", request: {} as any };

/** Создание и правка клиента вместе с его запросом (что ищет). Запрос — основа обезличенной карточки на бирже. */
export function ClientModal({ open, onClose, onSaved, client }: { open: boolean; onClose: () => void; onSaved: (c: any) => void; client?: any }) {
  const [v, setV] = useState<any>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const cats = useApi<any[]>(open ? "/dictionaries/categories/" : null);
  const cities = useApi<any[]>(open ? "/geo/cities/" : null);
  const districts = useApi<any[]>(open && v.request.city ? "/geo/districts/" : null, { city: v.request.city });

  useEffect(() => {
    if (open) setV(client ? { name: client.name, phone: client.phone, legal_basis: client.legal_basis, notes: client.notes, request: { ...(client.request || {}) } } : EMPTY);
  }, [open, client]);

  const setReq = (o: any) => setV({ ...v, request: { ...v.request, ...o } });
  const save = async () => {
    setBusy(true);
    setErr("");
    try {
      const body = { ...v, request: Object.fromEntries(Object.entries(v.request).filter(([, x]) => x !== "" && x !== undefined && x !== null)) };
      const c = client ? await patch(`/crm/contacts/${client.id}/`, body) : await post("/crm/contacts/", body);
      toast("Сохранено");
      onSaved(c);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  const ds: string[] = v.request.districts || [];
  return (
    <Modal open={open} onClose={onClose} wide title={client ? "Клиент" : "Новый клиент"}
      footer={<><Button variant="secondary" onClick={onClose}>Отмена</Button><Button loading={busy} onClick={save} disabled={!v.name || !v.phone}>Сохранить</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Input label="Имя" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        <Input label="Телефон" placeholder="+996 700 000 000" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} disabled={!!client} />
        <Select label="Цель" value={v.request.deal || ""} onChange={(e) => setReq({ deal: e.target.value })} options={[["", "—"], ["SALE", "Купить"], ["RENT", "Снять"]]} />
        <Select label="Тип недвижимости" value={v.request.category || ""} onChange={(e) => setReq({ category: e.target.value })}
          options={[["", "—"], ...((cats.data || []).map((c) => [c.code, c.name]) as [string, string][])]} />
        <Select label="Комнат" value={String(v.request.rooms ?? "")} onChange={(e) => setReq({ rooms: e.target.value })} options={[["", "—"], ["1", "1"], ["2", "2"], ["3", "3"], ["4+", "4 и больше"]]} />
        <Input label="Бюджет до, $" inputMode="numeric" value={v.request.budget_max ?? ""} onChange={(e) => setReq({ budget_max: Number(e.target.value.replace(/\D/g, "")) || "" })} />
        <Input label="Площадь от, м²" inputMode="numeric" value={v.request.area_min ?? ""} onChange={(e) => setReq({ area_min: e.target.value.replace(/\D/g, "") })} />
        <Select label="Город" value={v.request.city || ""} onChange={(e) => setReq({ city: e.target.value, districts: [] })}
          options={[["", "—"], ...((cities.data || []).map((c) => [c.id, c.name]) as [string, string][])]} />
      </div>
      {districts.data?.length ? (
        <div className="mt-3">
          <div className="mb-1.5 text-sm font-medium">Районы</div>
          <div className="flex flex-wrap gap-1.5">
            {districts.data.map((d) => {
              const on = ds.includes(d.id);
              return <button key={d.id} type="button" onClick={() => setReq({ districts: on ? ds.filter((x) => x !== d.id) : [...ds, d.id] })}
                className={`h-8 rounded-full border px-3 text-[13px] ${on ? "border-ember bg-ember-tint text-ember" : "border-[#d9dde5] text-graphite hover:border-ember"}`}>{d.name}</button>;
            })}
          </div>
        </div>
      ) : null}
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Select label="Основание обработки данных" value={v.legal_basis} onChange={(e) => setV({ ...v, legal_basis: e.target.value })}
          options={[["CONSENT_VERBAL", "Устное согласие"], ["CONTRACT", "Договор"], ["CONSENT_APP", "Согласие в приложении"]]} />
      </div>
      <div className="mt-3"><Textarea label="Заметки (видны только вам, на биржу не попадают)" value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></div>
      {err ? <p className="mt-2 text-sm text-danger">{err}</p> : null}
    </Modal>
  );
}
