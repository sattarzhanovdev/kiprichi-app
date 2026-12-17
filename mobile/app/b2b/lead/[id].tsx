import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowUpRight, MessageSquare, Phone, Plus } from 'lucide-react-native';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { get, post } from '@/api/client';
import { ListingCard } from '@/components/ListingCard';
import { ArtEmpty, BlockTitle, Chip as Pill, CircleButton, Panel } from '@/components/MockKit';
import { TaskSheet } from '@/components/TaskSheet';
import { Avatar, Button, Chip, Header, Input, KV, Loader, Screen, Sheet, T, toast } from '@/components/ui';
import { ago, formatPhone, STAGES } from '@/lib/format';
import { useDict } from '@/lib/hooks';
import { SOURCE_TAG } from '@/lib/cabinet';
import { colors } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

const FLOW = ['NEW', 'FIRST_CONTACT', 'VIEWING', 'NEGOTIATION', 'WON'];
const ACT: Record<string, string> = { call: 'Звонок', message: 'Сообщение', meeting: 'Встреча', note: 'Заметка', stage_change: 'Этап', task_done: 'Задача выполнена' };

/** R-21: карточка лида — контакт, этапы воронки, активность, задачи. */
export default function Lead() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['lead', id], queryFn: () => get(`/crm/leads/${id}/`) });
  const lost = useDict('lost_reason');
  const [note, setNote] = useState('');
  const [taskOpen, setTaskOpen] = useState(false);
  const [stageSheet, setStageSheet] = useState<null | 'WON' | 'LOST'>(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  if (q.isLoading) return <View style={{ flex: 1, backgroundColor: colors.canvas }}><Loader /></View>;
  const l = q.data;
  const refresh = () => { q.refetch(); qc.invalidateQueries({ queryKey: ['leads'] }); qc.invalidateQueries({ queryKey: ['portfolio'] }); };

  const setStage = async (stage: string, extra: any = {}) => {
    if ((stage === 'WON' || stage === 'LOST') && !extra.confirmed) return setStageSheet(stage as any);
    try {
      await post(`/crm/leads/${id}/stage/`, { stage, ...extra });
      setStageSheet(null);
      refresh();
    } catch (e: any) { toast(e.message); }
  };
  const log = async (kind: string, text = '') => {
    await post(`/crm/leads/${id}/activities/`, { kind, text });
    refresh();
  };
  const call = () => { log('call', 'Исходящий звонок'); Linking.openURL(`tel:${l.contact.phone}`); };
  const wa = () => { log('message', 'WhatsApp'); Linking.openURL(`https://wa.me/${l.contact.phone.replace(/\D/g, '')}`); };

  return (
    <Screen header={<Header title="Лид" subtitle={ago(l.created_at)} />} contentStyle={{ paddingHorizontal: 20 }} footer={
      l.conversation_id ? <Button title="Написать клиенту" icon={<MessageSquare color={colors.paper} size={18} />}
        onPress={() => router.push(`/messages/${l.conversation_id}`)} /> :
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Button title="WhatsApp" variant="secondary" icon={<MessageSquare color={colors.ink} size={18} strokeWidth={1.7} />} style={{ flex: 1 }} onPress={wa} />
        <Button title="Позвонить" icon={<Phone color={colors.paper} size={18} strokeWidth={1.7} />} style={{ flex: 1 }} onPress={call} />
      </View>
    }>
      <Panel style={st.hero}>
        <Avatar name={l.contact.name} size={60} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v="heading" numberOfLines={2}>{l.contact.name}</T>
          <T v="bodySm" color={colors.muted}>{formatPhone(l.contact.phone)}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
            <Pill label={SOURCE_TAG[l.source] || l.source_label} t="blue" />
            <Pill label={STAGES[l.stage]} t={l.stage === 'WON' ? 'green' : l.stage === 'LOST' ? 'red' : 'accent'} />
          </View>
        </View>
        <CircleButton icon={ArrowUpRight} label="Карточка клиента" onPress={() => router.push(`/b2b/client/${l.contact.id}`)} />
      </Panel>

      <BlockTitle title="Этап воронки" caption={l.stage === 'LOST' && l.lost_reason ? `Причина: ${l.lost_reason}` : undefined} />
      <Panel style={{ padding: 14 }}>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {FLOW.map((s, i) => {
            const reached = l.stage !== 'LOST' && FLOW.indexOf(l.stage) >= i;
            return <View key={s} style={[st.step, reached && { backgroundColor: l.stage === 'WON' ? '#5DAA4B' : colors.ember }]} />;
          })}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 12 }}>
          {FLOW.map((s) => <Chip key={s} label={STAGES[s]} selected={l.stage === s} onPress={() => setStage(s)} />)}
          <Chip label="Проигран" selected={l.stage === 'LOST'} onPress={() => setStage('LOST')} />
        </ScrollView>
      </Panel>

      <BlockTitle title="Детали" />
      <Panel style={{ paddingHorizontal: 14, paddingVertical: 2 }}>
        <KV label="Создан" value={ago(l.created_at)} />
        <KV label="Ответственный" value={l.responsible_name} />
        <KV label="Первый ответ" value={l.first_response_at ? ago(l.first_response_at) : 'ещё не было'} />
        {l.deal_amount ? <KV label="Сумма сделки" value={`${Math.round(l.deal_amount).toLocaleString('ru')} $`} /> : null}
        {l.contact.request?.budget_max ? <KV label="Запрос клиента" value={`${l.contact.request.rooms || ''}-комн. до ${l.contact.request.budget_max} $`} /> : null}
      </Panel>

      {l.comment ? <>
        <BlockTitle title="Требования клиента" />
        <Panel style={{ padding: 14 }}><T v="bodySm" color={colors.ink}>{l.comment}</T></Panel>
      </> : null}

      {l.listing_card ? (
        <>
          <BlockTitle title="Объект" />
          <ListingCard item={l.listing_card} width={300} />
        </>
      ) : null}

      <BlockTitle title="Задачи" action="Добавить" onAction={() => setTaskOpen(true)} />
      {l.tasks.length ? (
        <Panel style={{ paddingHorizontal: 14, paddingVertical: 2 }}>
          {l.tasks.map((t: any, i: number) => (
            <View key={t.id} style={[st.task, i > 0 && st.divided]}>
              <View style={[st.taskDot, t.done && { backgroundColor: '#5DAA4B' }]} />
              <T v="bodySm" weight={500} color={t.done ? colors.muted : colors.ink} style={[{ flex: 1 }, t.done && { textDecorationLine: 'line-through' }]}>{t.title}</T>
              <Pill label={t.done ? 'выполнена' : new Date(t.due_at).toLocaleString('ru', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                t={t.done ? 'green' : new Date(t.due_at) < new Date() ? 'red' : 'muted'} />
            </View>
          ))}
        </Panel>
      ) : (
        <Pressable onPress={() => setTaskOpen(true)} style={st.addTask} accessibilityRole="button">
          <Plus size={16} color={colors.ember} />
          <T v="bodySm" weight={600} color={colors.ember}>Запланировать звонок или показ</T>
        </Pressable>
      )}

      <BlockTitle title="Активность" />
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}><Input value={note} onChangeText={setNote} placeholder="Заметка или итог разговора" /></View>
        <Button title="OK" small style={{ height: 52, width: 64, paddingHorizontal: 0 }} disabled={!note.trim()} onPress={async () => { await log('note', note); setNote(''); }} />
      </View>
      {l.activities.length ? (
        <Panel style={{ padding: 14 }}>
          {l.activities.map((a: any, i: number) => (
            <View key={a.id} style={st.event}>
              <View style={st.rail}>
                <View style={[st.railDot, i === 0 && { backgroundColor: colors.ember }]} />
                {i < l.activities.length - 1 ? <View style={st.railLine} /> : null}
              </View>
              <View style={{ flex: 1, paddingBottom: 14 }}>
                <T v="caption" color={colors.muted}>{ACT[a.kind] || a.kind} · {a.actor_name || 'система'} · {ago(a.created_at)}</T>
                <T v="bodySm" color={colors.ink}>{a.kind === 'stage_change' ? `${STAGES[a.payload.from] || '—'} → ${STAGES[a.payload.to]}${a.payload.lost_reason ? ` (${a.payload.lost_reason})` : ''}` : a.payload.text}</T>
              </View>
            </View>
          ))}
        </Panel>
      ) : <ArtEmpty art="plans" title="Пока тихо" text="Звонки, сообщения и заметки появятся здесь" />}

      <TaskSheet visible={taskOpen} onClose={() => setTaskOpen(false)} onSaved={refresh} lead={id} contact={l.contact.id} />
      <Sheet visible={!!stageSheet} onClose={() => setStageSheet(null)} title={stageSheet === 'WON' ? 'Сделка закрыта' : 'Лид проигран'}>
        {stageSheet === 'WON' ? (
          <Input label="Сумма сделки, $" value={amount} onChangeText={(t) => setAmount(t.replace(/\D/g, ''))} keyboardType="number-pad" autoFocus />
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            {(lost.data || []).map((r: any) => <Chip key={r.code} label={r.name} selected={reason === r.name} onPress={() => setReason(r.name)} />)}
          </View>
        )}
        <Button title="Сохранить" disabled={stageSheet === 'WON' ? !amount : !reason}
          onPress={() => setStage(stageSheet!, { confirmed: true, deal_amount: amount || undefined, lost_reason: reason || undefined })} />
      </Sheet>
    </Screen>
  );
}

const st = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  step: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.warmTile },
  task: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  divided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  taskDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.ember },
  addTask: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 48, borderRadius: 14,
    borderWidth: 1, borderStyle: 'dashed', borderColor: colors.line },
  event: { flexDirection: 'row', gap: 10 },
  rail: { width: 12, alignItems: 'center' },
  railDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.line, marginTop: 4 },
  railLine: { flex: 1, width: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginTop: 2 },
});
