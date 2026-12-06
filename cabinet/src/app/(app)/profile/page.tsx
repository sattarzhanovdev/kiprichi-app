"use client";
import { useEffect, useState } from "react";

import { Badge, Button, Card, ErrorBox, Input, PageHeader, Spinner, Textarea, toast } from "@/components/ui";
import { patch } from "@/lib/api";
import { useApi } from "@/lib/hooks";

const SPEC: [string, string][] = [["SALE", "Продажа"], ["RENT", "Аренда"], ["NEW_BUILDING", "Новостройки"], ["COMMERCIAL", "Коммерция"]];

/** Публичный профиль специалиста: его видят клиенты в каталоге и при подборе риелтора. */
export default function Profile() {
  const q = useApi<any>("/crm/profile/");
  const [v, setV] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (q.data && !v) setV(q.data); }, [q.data, v]);
  if (!v) return q.error ? <ErrorBox error={q.error} /> : <Spinner />;
  const save = async () => {
    setBusy(true);
    try {
      await patch("/crm/profile/", { full_name: v.full_name, about: v.about, experience_years: Number(v.experience_years) || 0, specializations: v.specializations,
        district_ids: v.district_ids, public_phone: v.public_phone, whatsapp: v.whatsapp, telegram: v.telegram });
      toast("Профиль сохранён");
      q.reload();
    } catch (e: any) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  };
  const specs: string[] = v.specializations || [];
  return (
    <div className="max-w-3xl">
      <PageHeader title="Профиль специалиста" subtitle={v.organization_name ? `Риелтор · ${v.organization_name}` : "Частный риелтор"}
        actions={<Badge tone={v.status === "APPROVED" ? "success" : "warning"}>{v.status === "APPROVED" ? "Проверен" : v.status}</Badge>} />
      <Card className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Input label="Имя и фамилия" value={v.full_name || ""} onChange={(e) => setV({ ...v, full_name: e.target.value })} />
          <Input label="Опыт, лет" inputMode="numeric" value={String(v.experience_years ?? "")} onChange={(e) => setV({ ...v, experience_years: e.target.value.replace(/\D/g, "") })} />
          <Input label="Телефон для клиентов" value={v.public_phone || ""} onChange={(e) => setV({ ...v, public_phone: e.target.value })} />
          <Input label="WhatsApp" value={v.whatsapp || ""} onChange={(e) => setV({ ...v, whatsapp: e.target.value })} />
          <Input label="Telegram" value={v.telegram || ""} onChange={(e) => setV({ ...v, telegram: e.target.value })} />
        </div>
        <div>
          <div className="mb-1.5 text-sm font-medium">Специализация</div>
          <div className="flex gap-1.5">
            {SPEC.map(([k, l]) => {
              const on = specs.includes(k);
              return <button key={k} onClick={() => setV({ ...v, specializations: on ? specs.filter((s) => s !== k) : [...specs, k] })}
                className={`h-8 rounded-full border px-3 text-[13px] ${on ? "border-ember bg-ember-tint text-ember" : "border-[#d9dde5] text-graphite"}`}>{l}</button>;
            })}
          </div>
        </div>
        <Textarea label="О себе" value={v.about || ""} onChange={(e) => setV({ ...v, about: e.target.value })} className="!min-h-32" />
        <div className="flex justify-end"><Button loading={busy} onClick={save}>Сохранить</Button></div>
      </Card>
    </div>
  );
}
