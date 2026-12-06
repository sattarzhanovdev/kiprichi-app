import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import React, { useState } from 'react';
import { Dimensions, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { get, post } from '@/api/client';
import { ListingCard } from '@/components/ListingCard';
import { Button, Checkbox, IconButton, Input, Loader, Sheet, T, Tag, tabular, toast } from '@/components/ui';
import { money, num } from '@/lib/format';
import { useSession } from '@/stores/session';
import { colors, radius } from '@/theme/tokens';

const W = Dimensions.get('window').width;

/** C-14: карточка ЖК — планировки, объявления, заявка в отдел продаж (лид у застройщика). */
export default function ComplexScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { requireAuth, account } = useSession();
  const q = useQuery({ queryKey: ['complex', id], queryFn: () => get(`/catalog/complexes/${id}/`) });
  const [form, setForm] = useState<{ layout?: string } | null>(null);
  const [name, setName] = useState(account?.name || '');
  const [consent, setConsent] = useState(true);
  const [loading, setLoading] = useState(false);
  if (q.isLoading) return <Loader />;
  const c = q.data;
  const send = async () => {
    setLoading(true);
    try {
      await post(`/catalog/complexes/${id}/requests/`, { name, layout: form?.layout, consent }, { b2c: true });
      toast('Заявка отправлена — отдел продаж свяжется с вами');
      setForm(null);
    } catch (e: any) {
      toast(e.message);
    } finally {
      setLoading(false);
    }
  };
  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <Image source={{ uri: c.cover_url }} style={{ width: W, height: W * 0.75, backgroundColor: colors.fog }} contentFit="cover" />
        <View style={{ position: 'absolute', top: insets.top + 8, left: 16 }}>
          <IconButton label="Назад" glass onPress={() => router.back()}><ChevronLeft color={colors.ink} size={26} /></IconButton>
        </View>
        <View style={{ padding: 16 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Tag label={c.deadline === 'Сдан' ? 'Сдан' : `Сдача ${c.deadline}`} tone={c.deadline === 'Сдан' ? 'success' : 'neutral'} />
            <Tag label={c.klass === 'business' ? 'Бизнес-класс' : 'Комфорт-класс'} />
          </View>
          <T v="title" style={{ marginTop: 12 }}>{c.name}</T>
          <T v="body" color={colors.graphite}>{c.district_name} р-н, {c.address}</T>
          <T v="heading" style={[tabular, { marginTop: 12 }]}>от {num(c.price_m2_from)} $/м²</T>
          <T v="bodySm">Застройщик: {c.developer}</T>
          <T v="body" style={{ marginTop: 16 }}>{c.description}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            {c.infrastructure.map((i: string) => <Tag key={i} label={i} />)}
          </View>

          <T v="title" style={{ marginTop: 32, marginBottom: 12 }}>Планировки</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {c.layouts.map((l: any) => (
              <View key={l.id} style={{ width: 200, borderWidth: 1, borderColor: colors.mist, borderRadius: radius.card, padding: 12 }}>
                <Image source={{ uri: l.scheme_url }} style={{ width: '100%', height: 130, borderRadius: radius.card }} contentFit="contain" />
                <T v="subheading" weight={600} style={{ marginTop: 8 }}>{l.rooms}-комн · {Number(l.area_total)} м²</T>
                <T v="bodySm" style={tabular}>от {money(l.price_from)}</T>
                <T v="caption">Свободно: {l.units_free}</T>
                <Button title="Узнать цену" variant="secondary" small style={{ marginTop: 8 }} onPress={() => requireAuth(() => setForm({ layout: l.id }))} />
              </View>
            ))}
          </ScrollView>

          {c.listings.length ? (
            <>
              <T v="title" style={{ marginTop: 32, marginBottom: 12 }}>Квартиры в продаже</T>
              <View style={{ gap: 24 }}>{c.listings.map((l: any) => <ListingCard key={l.id} item={l} width={W - 32} />)}</View>
            </>
          ) : null}
        </View>
      </ScrollView>
      <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: 16, paddingBottom: Math.max(insets.bottom, 16), backgroundColor: colors.canvas, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }}>
        <Button title="Оставить заявку в отдел продаж" onPress={() => requireAuth(() => setForm({}), 'Войдите, чтобы отправить заявку')} />
      </View>
      <Sheet visible={!!form} onClose={() => setForm(null)} title="Заявка в отдел продаж">
        <Input label="Имя" value={name} onChangeText={setName} />
        <Checkbox checked={consent} onChange={setConsent} label="Передать застройщику моё имя и номер телефона" />
        <Button title="Отправить" style={{ marginTop: 16 }} onPress={send} loading={loading} disabled={!consent || !name} />
      </Sheet>
    </View>
  );
}
