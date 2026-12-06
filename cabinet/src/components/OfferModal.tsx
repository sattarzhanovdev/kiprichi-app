"use client";
import { useEffect, useState } from "react";

import { api, post } from "@/lib/api";

import { Button, Input, Modal, Textarea, toast } from "./ui";

/** Выставить контакты на биржу (MARKET) или передать конкретному риелтору (DIRECT). */
export function OfferModal({ contacts, mode, onClose, onDone }: { contacts: any[]; mode: "MARKET" | "DIRECT" | null; onClose: () => void; onDone: (offer: any) => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priceV, setPrice] = useState(mode === "MARKET" ? "300" : "0");
  const [phone, setPhone] = useState("");
  const [recipient, setRecipient] = useState<any>(null);
  const [lookupErr, setLookupErr] = useState("");
  const [busy, setBusy] = useState(false);
  const consented = contacts.filter((c) => c.transfer_consent_at).length;

  useEffect(() => {
    setPrice(mode === "MARKET" ? "300" : "0");
    setTitle(mode === "DIRECT" ? "Передача клиентов" : "");
    setRecipient(null);
    setPhone("");
  }, [mode]);

  useEffect(() => {
    const digits = phone.replace(/\D/g, "");
    setRecipient(null);
    setLookupErr("");
    if (mode !== "DIRECT" || digits.length < 9) return;
    const t = setTimeout(() => {
      api("/exchange/recipients/", { params: { phone: digits.length === 9 ? `+996${digits}` : `+${digits}` } })
        .then(setRecipient).catch((e) => setLookupErr(e.message));
    }, 300);
    return () => clearTimeout(t);
  }, [phone, mode]);

  if (!mode) return null;
  const total = Number(priceV || 0) * contacts.length;
  const submit = async () => {
    setBusy(true);
    try {
      const digits = phone.replace(/\D/g, "");
      const offer = await post("/exchange/offers/", {
        kind: mode, title, description, price_per_contact: priceV || 0, contact_ids: contacts.map((c) => c.id),
        recipient_phone: mode === "DIRECT" ? (digits.length === 9 ? `+996${digits}` : `+${digits}`) : undefined,
      });
      toast(mode === "MARKET" ? "Подборка выставлена на биржу" : "Предложение отправлено риелтору");
      onDone(offer);
    } catch (e: any) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={mode === "MARKET" ? `На биржу: ${contacts.length} контакт.` : `Передать риелтору: ${contacts.length} контакт.`}
      footer={<><Button variant="secondary" onClick={onClose}>Отмена</Button><Button loading={busy} onClick={submit} disabled={!title || (mode === "DIRECT" && !recipient)}>{mode === "MARKET" ? "Выставить" : "Отправить"}</Button></>}>
      <div className="space-y-3">
        {mode === "DIRECT" ? (
          <div>
            <Input label="Телефон риелтора" placeholder="700 123 456" value={phone} onChange={(e) => setPhone(e.target.value)} />
            {recipient ? <p className="mt-1.5 text-sm text-success">✓ {recipient.name}{recipient.organization ? ` · ${recipient.organization}` : ""}{recipient.same_organization ? " (ваш коллега — можно передать через «Ответственный» в карточке клиента)" : ""}</p> : null}
            {lookupErr ? <p className="mt-1.5 text-sm text-danger">{lookupErr}</p> : null}
          </div>
        ) : null}
        <Input label="Название" placeholder="Покупатели 1–2-комн. квартир, Бишкек" value={title} onChange={(e) => setTitle(e.target.value)} />
        <Textarea label="Описание для покупателей" placeholder="Свежие запросы за ноябрь, бюджеты $50–90 тыс." value={description} onChange={(e) => setDescription(e.target.value)} />
        <Input label={mode === "MARKET" ? "Цена за контакт, сом" : "Цена за контакт, сом (0 — бесплатно)"} inputMode="numeric" value={priceV} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))} />
        <div className="rounded-lg bg-[#f7f8fa] p-3 text-[13px] leading-5 text-graphite">
          <b className="text-ink">Как это работает.</b> Покупатель видит только обезличенный запрос: что ищет клиент, бюджет, район — без имени и телефона.
          {" "}{consented} из {contacts.length} клиентов уже дали согласие на передачу — их контакты уйдут сразу после оплаты.
          Остальным придёт SMS с просьбой разрешить передачу; деньги за такой контакт вы получите после согласия, а при отказе или молчании 7 дней они вернутся покупателю.
          {total ? <> Максимальная выручка: <b className="text-ink">{total.toLocaleString("ru-RU")} сом</b> до комиссии биржи.</> : null}
        </div>
      </div>
    </Modal>
  );
}
