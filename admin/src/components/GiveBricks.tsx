"use client";
import { useState } from "react";

import { Button, ErrorBox, Input, Modal, toast } from "@/components/ui";
import { api, uuid } from "@/lib/api";

type Target = { id: string; name?: string; phone: string; balance: number };

const PRESETS = [50, 100, 500, 1000];

/** Начисление и списание кирпичей. Монтируется при открытии, поэтому форма и ключ идемпотентности всегда новые. */
export function GiveBricks({ user, onClose, onDone }: { user: Target; onClose: () => void; onDone: () => void }) {
  const [take, setTake] = useState(false);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<any>(null);
  // Один ключ на окно: повторный клик или повтор после обрыва связи не начислит дважды.
  const [key, setKey] = useState(uuid);
  const n = Number(amount);
  const valid = Number.isInteger(n) && n > 0 && n <= 1_000_000;
  const change = (fn: () => void) => { fn(); setKey(uuid()); setError(null); };

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<any>("/ledger/", {
        method: "POST",
        body: { account_id: user.id, amount: take ? -n : n, reason: reason.trim() },
        headers: { "Idempotency-Key": key },
      });
      toast(`${take ? "Списано" : "Начислено"}: ${n}. Баланс: ${r.balance}`);
      onDone();
      onClose();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={take ? "Списать кирпичи" : "Дать кирпичи"} footer={
      <Button onClick={submit} disabled={busy || !valid || !reason.trim()}>{take ? "Списать" : "Начислить"}{valid ? ` ${n}` : ""}</Button>
    }>
      <ErrorBox error={error} />
      <div className="space-y-4">
        <div className="text-sm">
          <div className="font-medium">{user.name || "Без имени"}</div>
          <div className="tabular text-pewter">{user.phone} · сейчас {user.balance} кирпичей</div>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant={take ? "secondary" : "primary"} onClick={() => change(() => setTake(false))}>Начислить</Button>
          <Button size="sm" variant={take ? "primary" : "secondary"} onClick={() => change(() => setTake(true))}>Списать</Button>
        </div>
        <Input label="Сколько кирпичей" type="number" min={1} step={1} autoFocus value={amount} onChange={(e) => change(() => setAmount(e.target.value))} />
        <div className="flex gap-2">
          {PRESETS.map((p) => <Button key={p} size="sm" variant="secondary" onClick={() => change(() => setAmount(String(p)))}>{p}</Button>)}
        </div>
        <Input label="Причина (обязательно, попадёт в аудит)" value={reason} onChange={(e) => change(() => setReason(e.target.value))} placeholder="Например: подарок за регистрацию" />
      </div>
    </Modal>
  );
}
