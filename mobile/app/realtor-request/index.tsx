import { ArrowUpRight } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { post } from '@/api/client';
import { MockCriteria, mockLine } from '@/components/MockCriteria';
import { mock, MockButton, MockIllustration } from '@/components/Mockup';
import { Button, Checkbox, Chip, Header, Input, Radio, Screen, T, toast } from '@/components/ui';
import { useCategories, useDistricts } from '@/lib/hooks';
import { Filters } from '@/stores/search';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

const GOALS = [['BUY', 'Купить'], ['RENT', 'Снять'], ['SELL', 'Продать'], ['RENT_OUT', 'Сдать']];
const TIMING = [['asap', 'Срочно'], ['month', 'В течение месяца'], ['later', 'Присматриваюсь']];

/** C-40: запрос на подбор персонального риелтора. */
export default function RealtorRequest() {
  const router = useRouter();
  const [draggingSlider, setDraggingSlider] = useState(false);
  const { cityId } = useSession();
  const districts = useDistricts(cityId);
  const categories = useCategories();
  const [editing, setEditing] = useState(false);
  const [goal, setGoal] = useState('BUY');
  const [criteria, setCriteria] = useState<Filters>({});
  const [ds, setDs] = useState<string[]>([]);
  const [timing, setTiming] = useState('month');
  const [channel, setChannel] = useState('call');
  const [comment, setComment] = useState('');
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    // Кнопка активна всегда и говорит, чего не хватает: раньше она молча оставалась серой.
    if (!consent) {
      toast('Отметьте согласие на передачу контактов внизу формы');
      return;
    }
    setLoading(true);
    try {
      const r = await post('/realtor-requests/', {
        goal, timing, channel, comment, consent,
        params: {
          deal: goal === 'RENT' || goal === 'RENT_OUT' ? 'RENT' : 'SALE',
          category: criteria.category, rooms: criteria.rooms?.[0],
          area_min: criteria.area_min, author_type: criteria.author_type,
          budget_max: criteria.price_max ? Number(criteria.price_max) : undefined, districts: ds, city: cityId,
        },
      }, { b2c: true });
      router.replace(`/realtor-request/${r.id}`);
    } catch (e: any) {
      toast(e.message);
    } finally {
      setLoading(false);
    }
  };

  if (!editing) {
    return (
      <Screen header={<Header />} contentStyle={{ paddingHorizontal: 24 }}>
        <MockIllustration asset="realtors" crop={[24, 99, 317, 292]} style={{ height: 288, marginTop: 10 }} />
        <T v="title" center style={{ marginTop: 39 }}>Ваш личный риелтор на старте</T>
        <T v="bodySm" center style={{ marginTop: 7 }}>Подберём специалиста по вашим требованиям и району.</T>
        <MockButton title="Далее" icon={ArrowUpRight} onPress={() => setEditing(true)} style={{ alignSelf: 'center', marginTop: 23 }} />
      </Screen>
    );
  }

  return (
    <Screen scrollEnabled={!draggingSlider} contentStyle={{ paddingHorizontal: 24 }} header={<Header onBack={() => setEditing(false)} />} footer={<Button title="Подобрать специалистов" onPress={submit} loading={loading} />}>
      <T v="title">Напишите ваши требования или выберите фильтр</T>
      <T v="bodySm" style={{ marginTop: 6, marginBottom: 15 }}>Опишите объект, который ищете, или задайте параметры ниже.</T>
      <Input value={comment} onChangeText={setComment} multiline placeholder="Напишите ваши требования"
        fieldStyle={{ minHeight: 138, backgroundColor: mock.light, borderColor: mock.light, borderRadius: 19 }} />
      <T v="title" style={{ marginTop: 24 }}>Выбор критериев</T>
      <View style={mockLine} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
        {GOALS.map(([value, label]) => <MockButton key={value} title={label} selected={goal === value} onPress={() => setGoal(value)} />)}
      </View>
      <MockCriteria onDragChange={setDraggingSlider} filters={criteria} categories={categories.data || []}
        update={(patch) => setCriteria((current) => ({ ...current, ...patch }))} />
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
      <Checkbox checked={consent} onChange={setConsent} label="Согласен передать имя и номер телефона выбранному специалисту" />
    </Screen>
  );
}
