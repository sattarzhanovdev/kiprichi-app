import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';

import { get, idem, post } from '@/api/client';
import { ArtTile, BlockTitle, Panel } from '@/components/MockKit';
import { Button, Checkbox, Chip, Header, Input, Loader, Radio, Screen, T, toast } from '@/components/ui';
import { track } from '@/lib/analytics';
import { colors, radius } from '@/theme/tokens';

/** R-04: публикация объекта — маппинг в объявление. Показываем, какие поля не уйдут в каталог. */
export default function Publish() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const p = useQuery({ queryKey: ['crm-property', id], queryFn: () => get(`/properties/${id}/`) });
  const quota = useQuery({ queryKey: ['quota-b2b'], queryFn: () => get('/me/listing-quota/') });
  const [v, setV] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (p.data && !v) setV({ title: p.data.title, description: p.data.description, channels: p.data.channels?.length ? p.data.channels : ['call', 'whatsapp'], contact_mode: 'SELF', show_in_reels: true });
  }, [p.data, v]);
  if (!v) return <Loader />;
  const q = quota.data;
  const limit = q && q.used >= q.limit && !['PENDING', 'PUBLISHED', 'PAUSED'].includes(p.data.listing?.status);

  const submit = async () => {
    setLoading(true);
    try {
      const r = await post(`/properties/${id}/listing/`, v, { headers: { 'Idempotency-Key': idem() } });
      track('listing_submitted', id);
      qc.invalidateQueries();
      toast(r.flags?.length ? 'Отправлено. Автопроверка нашла замечания — модератор посмотрит' : 'Отправлено на модерацию');
      router.back();
    } catch (e: any) {
      if (e.code === 'plan_limit_reached') router.push('/b2b/plans');
      toast(e.message);
    } finally { setLoading(false); }
  };

  return (
    <Screen header={<Header title="Публикация" subtitle="Проверим и выложим в каталог" />} contentStyle={{ paddingHorizontal: 20 }} footer={limit ? <Button title="Повысить тариф" onPress={() => router.push('/b2b/plans')} /> : <Button title="Отправить на модерацию" onPress={submit} loading={loading} />}>
      {q ? (
        <Panel style={{ padding: 14, marginBottom: 16 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
            <T v="caption" color={colors.muted}>Лимит тарифа</T>
            <T v="caption" weight={600} color={colors.ink}>{q.used} из {q.limit}</T>
          </View>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.warmTile, overflow: 'hidden' }}>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.ember, width: `${Math.min(100, q.limit ? (q.used / q.limit) * 100 : 0)}%` }} />
          </View>
        </Panel>
      ) : null}
      {limit ? (
        <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, marginBottom: 16, backgroundColor: colors.emberTint, shadowOpacity: 0, elevation: 0 }}>
          <ArtTile name="bricks" size={48} style={{ backgroundColor: colors.paper }} />
          <T v="bodySm" color={colors.ink} style={{ flex: 1 }}>Лимит объявлений по тарифу исчерпан. Повысьте тариф или снимите одно из объявлений.</T>
        </Panel>
      ) : null}
      <Input label="Заголовок" value={v.title} onChangeText={(t) => setV({ ...v, title: t })} />
      <Input label="Описание" value={v.description} onChangeText={(t) => setV({ ...v, description: t })} multiline hint="Без телефонов и ссылок — иначе модерация отклонит" />
      <BlockTitle title="Контакт в объявлении" />
      <Radio label="Мой номер" selected={v.contact_mode === 'SELF'} onPress={() => setV({ ...v, contact_mode: 'SELF' })} />
      <Radio label="Номер агентства" selected={v.contact_mode === 'ORGANIZATION'} onPress={() => setV({ ...v, contact_mode: 'ORGANIZATION' })} />
      <Radio label="Ответственного сотрудника" selected={v.contact_mode === 'RESPONSIBLE'} onPress={() => setV({ ...v, contact_mode: 'RESPONSIBLE' })} />
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        {[['call', 'Звонок'], ['whatsapp', 'WhatsApp'], ['telegram', 'Telegram']].map(([c, l]) => (
          <Chip key={c} label={l} selected={v.channels.includes(c)} onPress={() => setV({ ...v, channels: v.channels.includes(c) ? v.channels.filter((x: string) => x !== c) : [...v.channels, c] })} />
        ))}
      </View>
      <Checkbox checked={v.show_in_reels} onChange={(x) => setV({ ...v, show_in_reels: x })} label="Показывать видео объекта в Reels" />
      <View style={{ backgroundColor: colors.warmTile, borderRadius: 16, padding: 14, marginTop: 16, flexDirection: 'row', alignItems: 'center' }}>
        <ArtTile name="folders" size={44} style={{ backgroundColor: colors.paper }} />
        <T v="bodySm" color={colors.muted} style={{ marginLeft: 12, flex: 1 }}>Не попадут в каталог: собственник и его телефон, комиссия, источник, эксклюзив, заметки{p.data.hide_exact_address ? ', номер дома' : ''}.</T>
      </View>
    </Screen>
  );
}
