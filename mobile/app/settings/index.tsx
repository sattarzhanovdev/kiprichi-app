import { useQuery, useQueryClient } from '@tanstack/react-query';
import { reloadAppAsync } from 'expo';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Check, Plus } from 'lucide-react-native';
import React, { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { API_URL, del, get, patch, post } from '@/api/client';
import { Pressable } from '@/components/Pressable';
import { Button, ErrorState, Header, ListRow, Loader, Screen, Segmented, Sheet, T, Toggle, toast } from '@/components/ui';
import { useSession } from '@/stores/session';
import { accent, ACCENTS, MORE_ACCENTS, saveAccent } from '@/theme/accent';
import { colors } from '@/theme/tokens';

const PUSH: [string, string][] = [['comment', 'Комментарии'], ['lead', 'Новые лиды'], ['listing', 'Статус объявлений'], ['price', 'Снижение цены в избранном'], ['bonus', 'Кирпичи и задания'], ['payment', 'Оплаты'], ['role', 'Заявки на роль']];

/** P-03: настройки — язык, город, валюта, push по типам, согласия, выгрузка и удаление аккаунта. */
export default function Settings() {
  const router = useRouter();
  const qc = useQueryClient();
  const s = useSession();
  const q = useQuery({ queryKey: ['settings'], queryFn: () => get('/me/settings/', undefined, { b2c: true }) });
  const consents = useQuery({ queryKey: ['consents'], queryFn: () => get('/me/consents/', undefined, { b2c: true }) });
  if (q.isLoading) return <Loader />;
  if (!q.data) return <Screen header={<Header title="Настройки" />}><ErrorState error={q.error} onRetry={q.refetch} /></Screen>;
  const d = q.data;
  const pushOn = d.push.all !== false;
  const save = async (body: any) => {
    try {
      const r = await patch('/me/settings/', body, { b2c: true });
      qc.setQueryData(['settings'], r);
      if (body.language) s.setLanguage(body.language);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Не удалось сохранить настройку');
    }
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
      <T v="heading" style={{ marginBottom: 4 }}>Приложение</T>
      <SwitchRow title="Уведомления" value={pushOn} onChange={(v) => save({ push: { all: v } })} />
      <SwitchRow title="Доступ к WhatsApp" subtitle="Показывать WhatsApp в ваших объявлениях"
        value={d.whatsapp_access !== false} onChange={(v) => save({ whatsapp_access: v })} />
      <SwitchRow title="Отправка новых сообщений" subtitle="Push, когда вам пишут в чат" disabled={!pushOn}
        value={pushOn && d.push.chat !== false} onChange={(v) => save({ push: { chat: v } })} />
      <ListRow title="Изменить номер" onPress={() => router.push('/settings/phone')} />
      <T v="heading" style={{ marginTop: 24 }}>Оформление</T>
      <AccentPicker />
      <T v="heading" style={{ marginTop: 24, marginBottom: 12 }}>Язык</T>
      <Segmented value={d.language} onChange={(v) => save({ language: v })} options={[{ value: 'ru', label: 'Русский' }, { value: 'ky', label: 'Кыргызча' }, { value: 'en', label: 'English' }]} />
      <T v="heading" style={{ marginTop: 24, marginBottom: 12 }}>Валюта цен</T>
      <Segmented value={d.display_currency} onChange={(v) => save({ display_currency: v })} options={[{ value: 'USD', label: 'Доллары $' }, { value: 'KGS', label: 'Сомы' }]} />
      <ListRow title="Город" subtitle={s.cityName} onPress={() => router.push('/city')} />
      <T v="heading" style={{ marginTop: 24, marginBottom: 4 }}>Push-уведомления</T>
      {PUSH.map(([k, l]) => (
        <SwitchRow key={k} title={l} disabled={!pushOn} value={pushOn && d.push[k] !== false} onChange={(v) => save({ push: { [k]: v } })} />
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

function SwitchRow({ title, subtitle, value, onChange, disabled }: {
  title: string; subtitle?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean;
}) {
  return (
    <View style={[st.switchRow, disabled && { opacity: 0.45 }]} pointerEvents={disabled ? 'none' : 'auto'}>
      <View style={{ flex: 1 }}>
        <T v="body">{title}</T>
        {subtitle ? <T v="caption">{subtitle}</T> : null}
      </View>
      <Toggle value={value} onChange={onChange} />
    </View>
  );
}

/** «Цветовая гамма»: четыре цвета из макета и палитра «Выбрать свой». Цвет применяется после перезапуска. */
function AccentPicker() {
  const [open, setOpen] = useState(false);
  const custom = MORE_ACCENTS.find((c) => c.value === accent);
  const choose = (value: string) => {
    if (value === accent) return;
    Alert.alert('Сменить цвет?', 'Приложение перезапустится, чтобы применить новый цвет.', [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Сменить', onPress: async () => {
        try {
          saveAccent(value);
          await reloadAppAsync('Смена цветовой гаммы');
        } catch {
          toast('Цвет сменится при следующем запуске приложения');
        }
      } },
    ]);
  };
  const swatch = (c: { name: string; value: string }, size: number) => (
    <Pressable key={c.value} onPress={() => choose(c.value)} hitSlop={6} accessibilityRole="button" accessibilityLabel={c.name}
      accessibilityState={{ selected: c.value === accent }}
      style={[st.swatch, { width: size, height: size, borderRadius: size / 2, backgroundColor: c.value }]}>
      {c.value === accent ? <Check size={size * 0.55} color={colors.paper} strokeWidth={3} /> : null}
    </Pressable>
  );
  return (
    <>
      <T v="body" color={colors.graphite} style={{ marginTop: 8, marginBottom: 10 }}>Цветовая гамма</T>
      <View style={st.swatches}>
        {ACCENTS.map((c) => swatch(c, 30))}
        {custom ? swatch(custom, 30) : null}
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => setOpen(true)} style={st.custom} accessibilityRole="button">
          <T v="caption" weight={600}>Выбрать свой</T>
          <Plus size={14} color={colors.graphite} />
        </Pressable>
      </View>
      <Sheet visible={open} onClose={() => setOpen(false)} title="Выбрать свой цвет">
        <View style={st.palette}>{[...ACCENTS, ...MORE_ACCENTS].map((c) => swatch(c, 52))}</View>
        <Button title="Готово" variant="secondary" onPress={() => setOpen(false)} />
      </Sheet>
    </>
  );
}

const st = StyleSheet.create({
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  swatches: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  swatch: { alignItems: 'center', justifyContent: 'center' },
  custom: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 34, paddingHorizontal: 12, borderRadius: 17, borderWidth: 1, borderColor: colors.line },
  palette: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 20, marginBottom: 24 },
});
