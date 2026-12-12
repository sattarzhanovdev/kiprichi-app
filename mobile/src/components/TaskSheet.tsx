import React, { useState } from 'react';
import { View } from 'react-native';

import { patch, post } from '@/api/client';

import { Button, Chip, Input, Sheet, toast } from './ui';

const KINDS = [['call', 'Звонок'], ['viewing', 'Показ'], ['meeting', 'Встреча'], ['docs', 'Документы'], ['other', 'Другое']];
const DAYS: [number, string][] = [[0, 'Сегодня'], [1, 'Завтра'], [2, 'Послезавтра'], [7, 'Через неделю']];
const DAY_MS = 86_400_000;
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const pad = (n: number) => String(n).padStart(2, '0');

/** Создание задачи или, если передан task, её редактирование. Форма пересоздаётся при каждом открытии. */
export function TaskSheet(props: {
  visible: boolean; onClose: () => void; onSaved: () => void; lead?: string; contact?: string; property?: string; task?: any;
}) {
  // Новый ключ на каждое открытие: форма заполняется заново, а при закрытии остаётся на месте до конца анимации.
  const [opens, setOpens] = useState(0);
  const [wasVisible, setWasVisible] = useState(props.visible);
  const [shownTask, setShownTask] = useState(props.task);
  if (props.visible !== wasVisible) {
    setWasVisible(props.visible);
    if (props.visible) { setOpens(opens + 1); setShownTask(props.task); }
  }
  return (
    <Sheet visible={props.visible} onClose={props.onClose} title={shownTask ? 'Редактировать задачу' : 'Новая задача'}>
      <TaskForm key={opens} {...props} task={shownTask} />
    </Sheet>
  );
}

function TaskForm({ onClose, onSaved, lead, contact, property, task }: {
  onClose: () => void; onSaved: () => void; lead?: string; contact?: string; property?: string; task?: any;
}) {
  const due0 = task?.due_at ? new Date(task.due_at) : null;
  const [title, setTitle] = useState(task?.title || '');
  const [kind, setKind] = useState(task?.kind || 'call');
  const [day, setDay] = useState(due0 ? Math.max(0, Math.round((midnight(due0) - midnight(new Date())) / DAY_MS)) : 0);
  const [hm, setHm] = useState(due0 ? `${pad(due0.getHours())}:${pad(due0.getMinutes())}` : '12:00');
  const [loading, setLoading] = useState(false);

  const save = async () => {
    const [h, m] = hm.split(':').map(Number);
    const due = new Date();
    due.setDate(due.getDate() + day);
    due.setHours(h || 12, m || 0, 0, 0);
    setLoading(true);
    try {
      if (task) await patch(`/crm/tasks/${task.id}/`, { title: title.trim(), kind, due_at: due.toISOString() });
      else await post('/crm/tasks/', { title: title.trim(), kind, due_at: due.toISOString(), lead, contact, property });
      onSaved();
      onClose();
    } catch (e: any) { toast(e.message); } finally { setLoading(false); }
  };
  return (
    <>
      <Input label="Что сделать" value={title} onChangeText={setTitle} placeholder="Перезвонить клиенту" autoFocus={!task} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {KINDS.map(([k, l]) => <Chip key={k} label={l} selected={kind === k} onPress={() => setKind(k)} />)}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {DAYS.map(([d, l]) => <Chip key={d} label={l} selected={day === d} onPress={() => setDay(d)} />)}
        {!DAYS.some(([d]) => d === day) ? <Chip label={`Через ${day} дн.`} selected /> : null}
      </View>
      <Input label="Время" value={hm} onChangeText={(t) => setHm(t.replace(/[^\d:]/g, '').slice(0, 5))} keyboardType="numbers-and-punctuation" />
      <Button title={task ? 'Сохранить' : 'Создать'} onPress={save} loading={loading} disabled={!title.trim()} />
    </>
  );
}
