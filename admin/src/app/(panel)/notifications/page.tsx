"use client";
import { useState } from "react";

import { Crud } from "@/components/Crud";
import { Button, Card, ErrorBox, Input, PageHeader, Select, Textarea, toast } from "@/components/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/hooks";

/** A-12: рассылки и шаблоны уведомлений. Push не содержит персональных данных клиентов. */
export default function Notifications() {
  const cities = useApi<any[]>("/api/v1/geo/cities/");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [segment, setSegment] = useState("all");
  const [city, setCity] = useState("");
  const [error, setError] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!confirm("Отправить рассылку выбранному сегменту?")) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api("/broadcast/", { method: "POST", body: { title, body, deep_link: link, segment, city } });
      toast(`Отправлено: ${r.sent}`);
      setTitle("");
      setBody("");
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-10">
      <PageHeader title="Уведомления" subtitle="Рассылки в центр уведомлений и push" />
      <Card className="max-w-2xl space-y-3">
        <h2 className="text-[17px] font-semibold">Новая рассылка</h2>
        <ErrorBox error={error} />
        <div className="grid grid-cols-2 gap-4">
          <Select label="Сегмент" value={segment} onChange={(e) => setSegment(e.target.value)} options={[["all", "Все пользователи"], ["pro", "Профессионалы"], ["city", "Город"]]} />
          {segment === "city" ? <Select label="Город" value={city} onChange={(e) => setCity(e.target.value)} options={[["", "—"], ...((cities.data || []).map((c) => [c.id, c.name]) as [string, string][])]} /> : <div />}
        </div>
        <Input label="Заголовок" value={title} onChange={(e) => setTitle(e.target.value)} />
        <Textarea label="Текст" value={body} onChange={(e) => setBody(e.target.value)} />
        <Input label="Deep link (необязательно)" value={link} onChange={(e) => setLink(e.target.value)} placeholder="/rewards/quests" />
        <Button onClick={send} loading={busy} disabled={!title}>Отправить</Button>
      </Card>
      <Crud title="Шаблоны событий" endpoint="/notification-templates/" fields={[
        { key: "event", label: "Событие" }, { key: "locale", label: "Язык", type: "select", options: [["ru", "RU"], ["ky", "KY"], ["en", "EN"]], default: "ru" },
        { key: "channel", label: "Канал", type: "select", options: [["push", "Push"], ["sms", "SMS"], ["email", "Email"]], default: "push" },
        { key: "title", label: "Заголовок" }, { key: "text", label: "Текст", type: "textarea" },
      ]} />
    </div>
  );
}
