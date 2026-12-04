import React, { useState } from 'react';
import { View } from 'react-native';

import { post } from '@/api/client';

import { Button, Chip, Input, Sheet, toast } from './ui';

const KINDS = [['call', 'Звонок'], ['viewing', 'Показ'], ['meeting', 'Встреча'], ['docs', 'Документы'], ['other', 'Другое']];

export function TaskSheet({ visible, onClose, onSaved, lead, contact, property }: { visible: boolean; onClose: () => void; onSaved: () => void; lead?: string; contact?: string; property?: string }) {
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState('call');
  const [day, setDay] = useState(0);
  const [hm, setHm] = useState('12:00');
  const [loading, setLoading] = useState(false);
  const save = async () => {
    const [h, m] = hm.split(':').map(Number);
    const due = new Date();
    due.setDate(due.getDate() + day);
    due.setHours(h || 12, m || 0, 0, 0);
    setLoading(true);
    try {
      await post('/crm/tasks/', { title, kind, due_at: due.toISOString(), lead, contact, property });
      setTitle('');
      onSaved();
      onClose();
    } catch (e: any) { toast(e.message); } finally { setLoading(false); }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Новая задача">
      <Input label="Что сделать" value={title} onChangeText={setTitle} placeholder="Перезвонить клиенту" autoFocus />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {KINDS.map(([k, l]) => <Chip key={k} label={l} selected={kind === k} onPress={() => setKind(k)} />)}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
        {[[0, 'Сегодня'], [1, 'Завтра'], [2, 'Послезавтра'], [7, 'Через неделю']].map(([d, l]) => <Chip key={d as number} label={l as string} selected={day === d} onPress={() => setDay(d as number)} />)}
      </View>
      <Input label="Время" value={hm} onChangeText={(t) => setHm(t.replace(/[^\d:]/g, '').slice(0, 5))} keyboardType="numbers-and-punctuation" />
      <Button title="Создать" onPress={save} loading={loading} disabled={!title.trim()} />
    </Sheet>
  );
}
