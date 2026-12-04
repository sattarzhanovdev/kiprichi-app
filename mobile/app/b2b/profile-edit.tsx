import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';

import { get, patch } from '@/api/client';
import { Button, Chip, Header, Input, Loader, Screen, T, toast } from '@/components/ui';
import { useDistricts } from '@/lib/hooks';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

const SPEC = [['SALE', 'Продажа'], ['RENT', 'Аренда'], ['NEW_BUILDING', 'Новостройки'], ['COMMERCIAL', 'Коммерция']];

/** R-31: редактирование публичного профиля специалиста (то, что видит клиент в C-41). */
export default function ProfileEdit() {
  const router = useRouter();
  const { cityId } = useSession();
  const districts = useDistricts(cityId);
  const q = useQuery({ queryKey: ['my-pro'], queryFn: () => get('/crm/profile/') });
  const [v, setV] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (q.data && !v) setV(q.data); }, [q.data, v]);
  if (!v) return <Loader />;
  const save = async () => {
    setSaving(true);
    try {
      await patch('/crm/profile/', { full_name: v.full_name, about: v.about, experience_years: Number(v.experience_years) || 0, specializations: v.specializations, district_ids: v.district_ids, public_phone: v.public_phone, whatsapp: v.whatsapp, telegram: v.telegram });
      toast('Профиль обновлён');
      router.back();
    } catch (e: any) { toast(e.message); } finally { setSaving(false); }
  };
  return (
    <Screen header={<Header title="Публичный профиль" />} footer={
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Button title="Как видят клиенты" variant="secondary" style={{ flex: 1 }} onPress={() => router.push(`/pro/${v.id}`)} />
        <Button title="Сохранить" style={{ flex: 1 }} onPress={save} loading={saving} />
      </View>
    }>
      <Input label="Имя в профиле" value={v.full_name} onChangeText={(t) => setV({ ...v, full_name: t })} />
      <Input label="О себе" value={v.about} onChangeText={(t) => setV({ ...v, about: t })} multiline />
      <Input label="Опыт, лет" value={String(v.experience_years)} onChangeText={(t) => setV({ ...v, experience_years: t.replace(/\D/g, '') })} keyboardType="number-pad" />
      <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8 }}>Специализация</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {SPEC.map(([c, l]) => <Chip key={c} label={l} selected={v.specializations.includes(c)} onPress={() => setV({ ...v, specializations: v.specializations.includes(c) ? v.specializations.filter((x: string) => x !== c) : [...v.specializations, c] })} />)}
      </View>
      <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8 }}>Районы</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {(districts.data || []).map((d: any) => <Chip key={d.id} label={d.name} selected={v.district_ids.includes(d.id)} onPress={() => setV({ ...v, district_ids: v.district_ids.includes(d.id) ? v.district_ids.filter((x: string) => x !== d.id) : [...v.district_ids, d.id] })} />)}
      </View>
      <Input label="Телефон для клиентов" value={v.public_phone} onChangeText={(t) => setV({ ...v, public_phone: t })} keyboardType="phone-pad" />
      <Input label="WhatsApp" value={v.whatsapp} onChangeText={(t) => setV({ ...v, whatsapp: t })} keyboardType="phone-pad" />
      <Input label="Telegram" value={v.telegram} onChangeText={(t) => setV({ ...v, telegram: t })} autoCapitalize="none" />
    </Screen>
  );
}
