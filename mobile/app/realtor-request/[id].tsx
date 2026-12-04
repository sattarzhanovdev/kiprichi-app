import { useQuery } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { BadgeCheck, CircleCheck } from 'lucide-react-native';
import React, { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { get, post } from '@/api/client';
import { Avatar, Button, Header, Loader, Screen, T, Tag, toast } from '@/components/ui';
import { STAGES } from '@/lib/format';
import { colors, radius } from '@/theme/tokens';

/** C-42 (подобранные специалисты) и C-43 (запрос отправлен / статус). */
export default function RequestDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const req = useQuery({ queryKey: ['rr', id], queryFn: () => get(`/realtor-requests/${id}/`, undefined, { b2c: true }) });
  const matches = useQuery({ queryKey: ['rr-matches', id], queryFn: () => get(`/realtor-requests/${id}/matches/`, undefined, { b2c: true }), enabled: req.data?.status === 'OPEN' });
  const [busy, setBusy] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  if (req.isLoading) return <Loader />;
  const r = req.data;

  const choose = async (pro: any) => {
    setBusy(pro.id);
    try {
      await post(`/realtor-requests/${id}/choose/`, { pro_id: pro.id }, { b2c: true });
      setChanging(false);
      req.refetch();
    } catch (e: any) { toast(e.message); } finally { setBusy(null); }
  };
  const cancel = () => Alert.alert('Отменить запрос?', 'Специалист больше не получит ваш контакт', [
    { text: 'Нет', style: 'cancel' },
    { text: 'Отменить', style: 'destructive', onPress: async () => { await post(`/realtor-requests/${id}/cancel/`, {}, { b2c: true }); router.replace('/(tabs)'); } },
  ]);

  if (r.status === 'CHOSEN' && !changing) {
    const c = r.chosen;
    return (
      <Screen header={<Header title="Запрос отправлен" />} footer={
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {c.whatsapp ? <Button title="WhatsApp" variant="secondary" style={{ flex: 1 }} onPress={() => Linking.openURL(`https://wa.me/${c.whatsapp.replace(/\D/g, '')}`)} /> : null}
            <Button title="Позвонить" style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${c.phone}`)} />
          </View>
          <Button title="Выбрать другого специалиста" variant="ghost" style={{ alignSelf: 'center' }} onPress={() => { setChanging(true); matches.refetch(); }} />
          <Button title="Отменить запрос" variant="ghost" style={{ alignSelf: 'center' }} onPress={cancel} />
        </View>
      }>
        <View style={{ alignItems: 'center', marginTop: 24 }}>
          <CircleCheck color={colors.success} size={56} strokeWidth={1.5} />
          <T v="title" center style={{ marginTop: 16 }}>{c.name} получил ваш запрос</T>
          <T v="body" color={colors.graphite} center style={{ marginTop: 8 }}>Специалист свяжется с вами. Вы тоже можете написать или позвонить первым.</T>
          <View style={{ marginTop: 16 }}><Tag label={`Статус: ${STAGES[c.lead_stage] || 'новый'}`} tone="ember" /></View>
        </View>
      </Screen>
    );
  }

  const list = changing ? (matches.data || []).filter((p: any) => p.id !== r.chosen?.id) : matches.data || [];
  return (
    <Screen header={<Header title="Подходящие специалисты" />} footer={<Button title="Отменить запрос" variant="secondary" onPress={cancel} />}>
      <T v="body" color={colors.graphite}>Выберите специалиста — он получит ваш контакт и запрос. {changing ? 'Прежний специалист потеряет доступ.' : ''}</T>
      {matches.isLoading ? <Loader /> : list.map((p: any) => (
        <Pressable key={p.id} onPress={() => router.push(`/pro/${p.id}`)} style={{ borderWidth: 1, borderColor: colors.mist, borderRadius: radius.card, padding: 16, marginTop: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Avatar name={p.name} initials={p.initials} uri={p.photo} size={56} />
            <View style={{ marginLeft: 12, flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <T v="subheading" weight={600}>{p.name}</T>
                <BadgeCheck color={colors.ember} size={16} style={{ marginLeft: 4 }} />
              </View>
              <T v="bodySm">{p.type_label}{p.organization ? ` · ${p.organization}` : ''}</T>
              <T v="caption">★ {p.rating} · {p.reviews_count} отзывов · {p.experience_years} лет опыта · {p.listings_count} объектов</T>
            </View>
          </View>
          {p.districts.length ? <T v="caption" style={{ marginTop: 8 }}>Районы: {p.districts.join(', ')}</T> : null}
          <Button title="Выбрать" style={{ marginTop: 12 }} loading={busy === p.id} onPress={() => choose(p)} />
        </Pressable>
      ))}
    </Screen>
  );
}
