import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { post } from '@/api/client';
import { Button, Header, ProgressSteps, Radio, Screen, Segmented, T, toast } from '@/components/ui';
import { useCategories } from '@/lib/hooks';
import { useSession } from '@/stores/session';

/** SELL-02: шаг 1 — категория и тип сделки. Создаёт черновик Property в личном пространстве. */
export default function SellStart() {
  const router = useRouter();
  const cats = useCategories();
  const { cityId } = useSession();
  const [deal, setDeal] = useState<'SALE' | 'RENT'>('SALE');
  const [cat, setCat] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const list = (cats.data || []).filter((c: any) => c.deal_types.includes(deal) && c.code !== 'new_building');

  const next = async () => {
    setLoading(true);
    try {
      const c = cats.data.find((x: any) => x.code === cat);
      const p = await post('/properties/', { category: c.id, deal_type: deal, city: cityId, channels: ['call', 'whatsapp'] }, { b2c: true });
      router.replace({ pathname: '/sell/[id]', params: { id: p.id } });
    } catch (e: any) {
      toast(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen header={<Header title="Новое объявление" />} footer={<Button title="Далее" onPress={next} disabled={!cat} loading={loading} />}>
      <ProgressSteps step={1} total={5} />
      <T v="title" style={{ marginTop: 24 }}>Что хотите сделать?</T>
      <View style={{ marginTop: 16, marginBottom: 24 }}>
        <Segmented value={deal} onChange={(v) => { setDeal(v); setCat(null); }} options={[{ value: 'SALE', label: 'Продать' }, { value: 'RENT', label: 'Сдать' }]} />
      </View>
      <T v="heading" style={{ marginBottom: 12 }}>Тип недвижимости</T>
      {list.map((c: any) => <Radio key={c.code} label={c.name} selected={cat === c.code} onPress={() => setCat(c.code)} />)}
    </Screen>
  );
}
