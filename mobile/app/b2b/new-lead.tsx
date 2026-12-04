import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { get, idem, post } from '@/api/client';
import { Button, Chip, Header, Input, Radio, Screen, T, toast } from '@/components/ui';
import { colors } from '@/theme/tokens';

const SOURCES = [['MANUAL', 'Звонок / визит'], ['RECOMMENDATION', 'Рекомендация'], ['CATALOG_WHATSAPP', 'WhatsApp'], ['REELS', 'Reels']];

/** R-25: зафиксировать обращение (ручной лид). Дубли — по телефону внутри пространства. */
export default function NewLead() {
  const router = useRouter();
  const qc = useQueryClient();
  const props = useQuery({ queryKey: ['crm-properties', 'pick'], queryFn: () => get('/properties/', { cabinet: 'b2b', page_size: 50 }) });
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+996 ');
  const [source, setSource] = useState('MANUAL');
  const [property, setProperty] = useState<string | null>(null);
  const [basis, setBasis] = useState('CONSENT_VERBAL');
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);
  const save = async () => {
    setLoading(true);
    try {
      const l = await post('/crm/leads/', { name, phone, source, property, legal_basis: basis, comment }, { headers: { 'Idempotency-Key': idem() } });
      qc.invalidateQueries({ queryKey: ['leads'] });
      qc.invalidateQueries({ queryKey: ['portfolio'] });
      toast('Лид создан');
      router.replace(`/b2b/lead/${l.id}`);
    } catch (e: any) { toast(e.message); } finally { setLoading(false); }
  };
  return (
    <Screen header={<Header title="Новое обращение" />} footer={<Button title="Создать лид" onPress={save} loading={loading} disabled={!name.trim() || phone.replace(/\D/g, '').length < 12} />}>
      <Input label="Имя клиента" value={name} onChangeText={setName} autoFocus />
      <Input label="Телефон" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8 }}>Откуда обращение</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {SOURCES.map(([s, l]) => <Chip key={s} label={l} selected={source === s} onPress={() => setSource(s)} />)}
      </View>
      <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8 }}>По объекту (необязательно)</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginBottom: 16 }}>
        {(props.data?.results || []).map((p: any) => <Chip key={p.id} label={(p.title || p.address).slice(0, 28)} selected={property === p.id} onPress={() => setProperty(property === p.id ? null : p.id)} />)}
      </ScrollView>
      <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8 }}>Основание обработки данных</T>
      <Radio label="Клиент согласился устно" selected={basis === 'CONSENT_VERBAL'} onPress={() => setBasis('CONSENT_VERBAL')} />
      <Radio label="Есть договор" selected={basis === 'CONTRACT'} onPress={() => setBasis('CONTRACT')} />
      <Input label="Комментарий" value={comment} onChangeText={setComment} multiline />
    </Screen>
  );
}
