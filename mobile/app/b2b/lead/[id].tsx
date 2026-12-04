import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MessageSquare, Phone, Plus } from 'lucide-react-native';
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { get, post } from '@/api/client';
import { ListingCard } from '@/components/ListingCard';
import { TaskSheet } from '@/components/TaskSheet';
import { Avatar, Button, Chip, Header, Input, KV, Loader, Screen, Sheet, T, Tag, toast } from '@/components/ui';
import { ago, formatPhone, STAGES } from '@/lib/format';
import { useDict } from '@/lib/hooks';
import { colors, radius } from '@/theme/tokens';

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
  if (q.isLoading) return <Loader />;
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
    <Screen header={<Header title="Лид" />} footer={
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Button title="WhatsApp" variant="secondary" icon={<MessageSquare color={colors.ink} size={20} />} style={{ flex: 1 }} onPress={wa} />
        <Button title="Позвонить" icon={<Phone color={colors.paper} size={20} />} style={{ flex: 1 }} onPress={call} />
      </View>
    }>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Avatar name={l.contact.name} size={64} />
        <View style={{ marginLeft: 16, flex: 1 }}>
          <T v="title">{l.contact.name}</T>
          <T v="body" color={colors.graphite}>{formatPhone(l.contact.phone)}</T>
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
            <Tag label={l.source_label} />
            <Tag label={STAGES[l.stage]} tone={l.stage === 'WON' ? 'success' : l.stage === 'LOST' ? 'danger' : 'ember'} />
          </View>
        </View>
      </View>

      <T v="heading" style={{ marginTop: 24, marginBottom: 12 }}>Этап</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {FLOW.map((s) => <Chip key={s} label={STAGES[s]} selected={l.stage === s} onPress={() => setStage(s)} />)}
        <Chip label="Проигран" selected={l.stage === 'LOST'} onPress={() => setStage('LOST')} />
      </ScrollView>
      {l.stage === 'LOST' && l.lost_reason ? <T v="caption" style={{ marginTop: 8 }}>Причина: {l.lost_reason}</T> : null}

      <View style={{ marginTop: 20 }}>
        <KV label="Создан" value={ago(l.created_at)} />
        <KV label="Ответственный" value={l.responsible_name} />
        <KV label="Первый ответ" value={l.first_response_at ? ago(l.first_response_at) : 'ещё не было'} />
        {l.deal_amount ? <KV label="Сумма сделки" value={`${Math.round(l.deal_amount).toLocaleString('ru')} $`} /> : null}
        {l.contact.request?.budget_max ? <KV label="Запрос клиента" value={`${l.contact.request.rooms || ''}-комн. до ${l.contact.request.budget_max} $`} /> : null}
      </View>

      {l.listing_card ? (
        <View style={{ marginTop: 20 }}>
          <T v="heading" style={{ marginBottom: 12 }}>Объект</T>
          <ListingCard item={l.listing_card} width={300} />
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 24 }}>
        <T v="heading" style={{ flex: 1 }}>Задачи</T>
        <Button title="Добавить" variant="ghost" icon={<Plus color={colors.ember} size={16} />} onPress={() => setTaskOpen(true)} />
      </View>
      {l.tasks.map((t: any) => <KV key={t.id} label={t.title} value={t.done ? 'выполнена' : new Date(t.due_at).toLocaleString('ru', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} />)}

      <T v="heading" style={{ marginTop: 24, marginBottom: 8 }}>Активность</T>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}><Input value={note} onChangeText={setNote} placeholder="Заметка или итог разговора" /></View>
        <Button title="OK" small style={{ height: 52 }} disabled={!note.trim()} onPress={async () => { await log('note', note); setNote(''); }} />
      </View>
      {l.activities.map((a: any) => (
        <View key={a.id} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.fog }}>
          <T v="caption">{ACT[a.kind] || a.kind} · {a.actor_name || 'система'} · {ago(a.created_at)}</T>
          <T v="bodySm" color={colors.ink}>{a.kind === 'stage_change' ? `${STAGES[a.payload.from] || '—'} → ${STAGES[a.payload.to]}${a.payload.lost_reason ? ` (${a.payload.lost_reason})` : ''}` : a.payload.text}</T>
        </View>
      ))}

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
      <View style={{ height: 8 }} />
      <Button title="Карточка клиента" variant="ghost" onPress={() => router.push(`/b2b/client/${l.contact.id}`)} style={{ alignSelf: 'flex-start' }} />
      <View style={{ borderRadius: radius.card }} />
    </Screen>
  );
}
