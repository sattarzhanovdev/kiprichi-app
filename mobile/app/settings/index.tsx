import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import React from 'react';
import { Alert, View } from 'react-native';

import { API_URL, del, get, patch, post } from '@/api/client';
import { Header, ListRow, Loader, Screen, Segmented, T, Toggle, toast } from '@/components/ui';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

const PUSH: [string, string][] = [['lead', 'Новые лиды'], ['listing', 'Статус объявлений'], ['price', 'Снижение цены в избранном'], ['bonus', 'Кирпичи и задания'], ['payment', 'Оплаты'], ['role', 'Заявки на роль']];

/** P-03: настройки — язык, город, валюта, push по типам, согласия, выгрузка и удаление аккаунта. */
export default function Settings() {
  const router = useRouter();
  const qc = useQueryClient();
  const s = useSession();
  const q = useQuery({ queryKey: ['settings'], queryFn: () => get('/me/settings/', undefined, { b2c: true }) });
  const consents = useQuery({ queryKey: ['consents'], queryFn: () => get('/me/consents/', undefined, { b2c: true }) });
  if (q.isLoading) return <Loader />;
  const d = q.data;
  const save = async (body: any) => {
    const r = await patch('/me/settings/', body, { b2c: true });
    qc.setQueryData(['settings'], r);
    if (body.language) s.setLanguage(body.language);
  };
  const marketing = (consents.data || []).find((c: any) => c.type === 'marketing' && !c.revoked_at);
  const exportData = async () => {
    await post('/me/data-export/', {}, { b2c: true });
    toast('Выгрузка сформирована и отправлена на email (если указан)');
  };
  const remove = () => Alert.alert('Удалить аккаунт?', 'Объявления будут сняты, персональные данные обезличены. Финансовые записи хранятся по закону.', [
    { text: 'Отмена', style: 'cancel' },
    { text: 'Удалить', style: 'destructive', onPress: async () => { await post('/me/delete/', {}, { b2c: true }); await s.logout(); qc.clear(); router.replace('/(tabs)'); } },
  ]);
  return (
    <Screen header={<Header title="Настройки" />}>
      <T v="heading" style={{ marginBottom: 12 }}>Язык</T>
      <Segmented value={d.language} onChange={(v) => save({ language: v })} options={[{ value: 'ru', label: 'Русский' }, { value: 'ky', label: 'Кыргызча' }, { value: 'en', label: 'English' }]} />
      <T v="heading" style={{ marginTop: 24, marginBottom: 12 }}>Валюта цен</T>
      <Segmented value={d.display_currency} onChange={(v) => save({ display_currency: v })} options={[{ value: 'USD', label: 'Доллары $' }, { value: 'KGS', label: 'Сомы' }]} />
      <ListRow title="Город" subtitle={s.cityName} onPress={() => router.push('/city')} />
      <T v="heading" style={{ marginTop: 24, marginBottom: 4 }}>Push-уведомления</T>
      {PUSH.map(([k, l]) => (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12 }}>
          <T v="body" style={{ flex: 1 }}>{l}</T>
          <Toggle value={d.push[k] !== false} onChange={(v) => save({ push: { [k]: v } })} />
        </View>
      ))}
      <T v="heading" style={{ marginTop: 24, marginBottom: 4 }}>Согласия</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12 }}>
        <T v="body" style={{ flex: 1 }}>Рекламные рассылки</T>
        <Toggle value={!!marketing} onChange={async (v) => {
          if (v) await post('/me/consents/', { type: 'marketing' }, { b2c: true });
          else await del('/me/consents/', { type: 'marketing' }, { b2c: true });
          consents.refetch();
        }} />
      </View>
      <ListRow title="Пользовательское соглашение" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/legal/terms/`)} />
      <ListRow title="Политика конфиденциальности" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/legal/privacy/`)} />
      <T v="heading" style={{ marginTop: 24, marginBottom: 4 }}>Данные</T>
      <ListRow title="Выгрузить мои данные" onPress={exportData} />
      <ListRow title="Удалить аккаунт" danger onPress={remove} chevron={false} />
      <T v="caption" color={colors.steel} style={{ marginTop: 24 }}>Кирпичи · версия 1.0.0</T>
    </Screen>
  );
}
