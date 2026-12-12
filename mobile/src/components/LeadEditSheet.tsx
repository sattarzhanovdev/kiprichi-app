import React, { useState } from 'react';

import { patch } from '@/api/client';

import { Button, Input, Sheet, toast } from './ui';

/** Быстрая правка лида из списка: что ищет клиент, комментарий и сумма сделки. */
export function LeadEditSheet({ lead, onClose, onSaved }: { lead: any | null; onClose: () => void; onSaved: () => void }) {
  // Держим последний лид, чтобы содержимое не пропадало во время анимации закрытия.
  const [shown, setShown] = useState(lead);
  if (lead && lead !== shown) setShown(lead);
  return (
    <Sheet visible={!!lead} onClose={onClose} title={shown ? `Лид · ${shown.contact?.name || 'клиент'}` : 'Лид'}>
      {shown ? <LeadForm key={shown.id + (shown.updated_at || '')} lead={shown} onClose={onClose} onSaved={onSaved} /> : null}
    </Sheet>
  );
}

function LeadForm({ lead, onClose, onSaved }: { lead: any; onClose: () => void; onSaved: () => void }) {
  const [summary, setSummary] = useState(lead.summary || '');
  const [comment, setComment] = useState(lead.comment || '');
  const [amount, setAmount] = useState(lead.deal_amount ? String(Math.round(Number(lead.deal_amount))) : '');
  const [loading, setLoading] = useState(false);

  const save = async () => {
    setLoading(true);
    try {
      await patch(`/crm/leads/${lead.id}/`, { summary: summary.trim(), comment: comment.trim(), deal_amount: amount ? Number(amount) : null });
      onSaved();
      onClose();
    } catch (e: any) { toast(e.message); } finally { setLoading(false); }
  };

  return (
    <>
      <Input label="Что ищет клиент" value={summary} onChangeText={setSummary} placeholder="2-комн. в центре до 80 000 $" maxLength={300} />
      <Input label="Комментарий" value={comment} onChangeText={setComment} placeholder="Заметка для себя" multiline />
      <Input label="Сумма сделки, $" value={amount} onChangeText={(t) => setAmount(t.replace(/\D/g, '').slice(0, 12))} keyboardType="number-pad" />
      <Button title="Сохранить" onPress={save} loading={loading} />
    </>
  );
}
