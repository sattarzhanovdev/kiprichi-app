import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { post } from '@/api/client';
import { Button, Checkbox, Chip, Header, Input, ProgressSteps, Radio, Screen, T, toast } from '@/components/ui';
import { useDistricts } from '@/lib/hooks';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

const GOALS = [['BUY', 'Купить'], ['RENT', 'Снять'], ['SELL', 'Продать'], ['RENT_OUT', 'Сдать']];
const TIMING = [['asap', 'Срочно'], ['month', 'В течение месяца'], ['later', 'Присматриваюсь']];

/** C-40: запрос на подбор персонального риелтора. */
export default function RealtorRequest() {
  const router = useRouter();
  const { cityId } = useSession();
  const districts = useDistricts(cityId);
  const [goal, setGoal] = useState('BUY');
  const [rooms, setRooms] = useState<number | null>(null);
  const [budget, setBudget] = useState('');
  const [ds, setDs] = useState<string[]>([]);
  const [timing, setTiming] = useState('month');
  const [channel, setChannel] = useState('call');
  const [comment, setComment] = useState('');
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setLoading(true);
    try {
      const r = await post('/realtor-requests/', {
        goal, timing, channel, comment, consent,
        params: { rooms, budget_max: budget ? Number(budget) : undefined, districts: ds, city: cityId },
      }, { b2c: true });
      router.replace(`/realtor-request/${r.id}`);
    } catch (e: any) {
      toast(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen header={<Header title="Подбор риелтора" />} footer={<Button title="Подобрать специалистов" onPress={submit} disabled={!consent} loading={loading} />}>
      <ProgressSteps step={1} total={2} />
      <T v="title" style={{ marginTop: 24 }}>Опишите задачу</T>
      <T v="bodySm" style={{ marginTop: 4, marginBottom: 16 }}>Покажем проверенных специалистов, которые работают в нужных районах</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {GOALS.map(([v, l]) => <Chip key={v} label={l} selected={goal === v} onPress={() => setGoal(v)} />)}
      </View>
      <T v="bodySm" weight={500} color={colors.ink} style={{ marginTop: 24, marginBottom: 8 }}>Комнат</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[1, 2, 3, 4].map((r) => <Chip key={r} label={r === 4 ? '4+' : String(r)} selected={rooms === r} onPress={() => setRooms(rooms === r ? null : r)} style={{ flex: 1, justifyContent: 'center' }} />)}
      </View>
      <View style={{ height: 16 }} />
      <Input label="Бюджет до, $" value={budget} onChangeText={(t) => setBudget(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="110 000" />
      <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8 }}>Районы</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {(districts.data || []).map((d: any) => <Chip key={d.id} label={d.name} selected={ds.includes(d.id)} onPress={() => setDs(ds.includes(d.id) ? ds.filter((x) => x !== d.id) : [...ds, d.id])} />)}
      </View>
      <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8 }}>Сроки</T>
      {TIMING.map(([v, l]) => <Radio key={v} label={l} selected={timing === v} onPress={() => setTiming(v)} />)}
      <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8, marginTop: 8 }}>Как с вами связаться</T>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
        {[['call', 'Звонок'], ['whatsapp', 'WhatsApp'], ['telegram', 'Telegram']].map(([v, l]) => <Chip key={v} label={l} selected={channel === v} onPress={() => setChannel(v)} />)}
      </View>
      <Input label="Комментарий" value={comment} onChangeText={setComment} multiline placeholder="Например: рядом со школой, не первый этаж" />
      <Checkbox checked={consent} onChange={setConsent} label="Согласен передать имя и номер телефона выбранному специалисту" />
    </Screen>
  );
}
