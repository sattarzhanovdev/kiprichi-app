import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Bell, Briefcase, Clock, FileText, Gift, Handshake, House, LogOut, Receipt, Settings, Users } from 'lucide-react-native';
import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { post } from '@/api/client';
import { Avatar, Button, Divider, ListRow, T, tabular } from '@/components/ui';
import { formatPhone, num } from '@/lib/format';
import { useMe } from '@/lib/hooks';
import { useSession } from '@/stores/session';
import { colors, radius } from '@/theme/tokens';

import { BrickIcon } from '@/components/BrickIcon';

const I = (Icon: any) => <Icon color={colors.ink} size={22} strokeWidth={1.5} />;

/** P-01: профиль (B2C и B2B-вариант). */
export default function Profile() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const qc = useQueryClient();
  const s = useSession();
  const me = useMe();
  const a = me.data;
  const b2b = s.cabinet.kind === 'b2b';

  if (!s.access) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: colors.paper }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 24 }}>
        <T v="title">Профиль</T>
        <T v="body" color={colors.graphite} style={{ marginTop: 8 }}>Войдите, чтобы сохранять объекты, связываться с авторами, публиковать объявления и получать кирпичи.</T>
        <Button title="Войти по номеру" style={{ marginTop: 24 }} onPress={() => router.push('/auth/phone')} />
        <Divider style={{ marginVertical: 24 }} />
        <ListRow title="Язык и город" subtitle={s.cityName} left={I(Settings)} onPress={() => router.push('/city')} />
      </ScrollView>
    );
  }

  const logout = async () => {
    try { await post('/auth/logout/', { refresh: s.refresh }, { b2c: true }); } catch { /* офлайн — выходим локально */ }
    await s.logout();
    qc.clear();
    router.replace('/(tabs)');
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.paper }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, paddingBottom: 48 }}>
      <Pressable onPress={() => router.push('/settings/profile')} style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Avatar name={a?.name} uri={a?.avatar_url} size={72} />
        <View style={{ marginLeft: 16, flex: 1 }}>
          <T v="title" numberOfLines={1}>{a?.name || 'Без имени'}</T>
          <T v="bodySm">{formatPhone(a?.phone)}</T>
          <T v="bodySm" weight={500} color={colors.ink} style={{ marginTop: 2 }}>Редактировать профиль</T>
        </View>
      </Pressable>

      {/* Кабинет */}
      <Pressable onPress={() => s.openCabinets(true)} style={{ marginTop: 24, borderWidth: 1, borderColor: colors.mist, borderRadius: radius.card, padding: 16, flexDirection: 'row', alignItems: 'center' }}>
        {b2b ? I(Briefcase) : I(House)}
        <View style={{ marginLeft: 12, flex: 1 }}>
          <T v="caption">Текущий кабинет</T>
          <T v="subheading" weight={600}>{b2b ? s.cabinet.title || 'Кабинет риелтора' : 'Личный'}</T>
        </View>
        <T v="bodySm" weight={500} color={colors.ember}>Сменить</T>
      </Pressable>

      {/* Кошелёк */}
      <Pressable onPress={() => router.push('/rewards')} style={{ marginTop: 12, backgroundColor: colors.fog, borderRadius: radius.card, padding: 16, flexDirection: 'row', alignItems: 'center' }}>
        <BrickIcon />
        <View style={{ marginLeft: 12, flex: 1 }}>
          <T v="caption">Кирпичи</T>
          <T v="heading" style={tabular}>{num(a?.balance ?? 0)}</T>
        </View>
        <T v="bodySm" weight={500} color={colors.ink}>Задания →</T>
      </Pressable>

      <View style={{ marginTop: 16 }}>
        {!b2b ? (
          <>
            <ListRow title="Мои объявления" subtitle="Продать или сдать без подписки" left={I(FileText)} onPress={() => router.push('/my-listings')} />
            <ListRow title="Подбор риелтора" left={I(Handshake)} onPress={() => router.push('/realtor-request/list')} />
            <ListRow title="История просмотров" left={I(Clock)} onPress={() => router.push('/history')} />
          </>
        ) : (
          <>
            <ListRow title="Клиенты" left={I(Users)} onPress={() => router.push('/b2b/clients')} />
            <ListRow title="Тарифы и подписка" left={I(Receipt)} onPress={() => router.push('/b2b/plans')} />
            <ListRow title="Публичный профиль" left={I(Briefcase)} onPress={() => router.push('/b2b/profile-edit')} />
            <ListRow title="Мои Reels" left={I(FileText)} onPress={() => router.push('/b2b/reels')} />
          </>
        )}
        <ListRow title="Уведомления" left={I(Bell)} onPress={() => router.push('/notifications')} />
        <ListRow title="Мои покупки и чеки" left={I(Receipt)} onPress={() => router.push('/settings/purchases')} />
        <ListRow title="Пригласить друга" subtitle="Вы и друг получите кирпичи" left={I(Gift)} onPress={() => router.push('/rewards/referral')} />
        {!a?.has_pro ? <ListRow title="Я риелтор / агентство / застройщик" subtitle="Подключить профессиональную роль" left={I(Briefcase)} onPress={() => router.push('/role')} /> : null}
        <ListRow title="Настройки" left={I(Settings)} onPress={() => router.push('/settings')} />
        <ListRow title="Выйти" left={<LogOut color={colors.danger} size={22} strokeWidth={1.5} />} danger onPress={logout} chevron={false} />
      </View>
    </ScrollView>
  );
}
