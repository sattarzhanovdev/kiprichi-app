import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ArrowUpRight, Bell, Briefcase, ChevronRight, Clock, FileText, Gift, Handshake, LogOut, LucideIcon, MessageSquare, Play, Receipt, Settings, Users } from 'lucide-react-native';
import React, { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { post } from '@/api/client';
import { ChatBadge, useChatUnread } from '@/components/ChatNotifications';
import { Art, ArtName, ArtTile, Hairline, Panel } from '@/components/MockKit';
import { mock, MockButton } from '@/components/Mockup';
import { Avatar, T, tabular } from '@/components/ui';
import { cabinetTitles, useBusinessRole } from '@/lib/cabinet';
import { formatPhone, num } from '@/lib/format';
import { useMe } from '@/lib/hooks';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

const roleArt: Record<string, ArtName> = { REALTOR: 'man', AGENCY: 'office', COMPANY: 'terrace', DEVELOPER: 'building' };

type Item = { title: string; subtitle?: string; icon: LucideIcon; onPress: () => void; right?: ReactNode; danger?: boolean };

function Menu({ items }: { items: Item[] }) {
  return (
    <Panel style={{ marginTop: 12, paddingVertical: 4 }}>
      {items.map(({ title, subtitle, icon: Icon, onPress, right, danger }, i) => (
        <Pressable key={title} accessibilityRole="button" onPress={onPress} style={({ pressed }) => [st.item, pressed && { opacity: 0.6 }]}>
          {i > 0 ? <Hairline style={st.divider} /> : null}
          <View style={[st.icon, danger && { backgroundColor: '#F8DCDC' }]}>
            <Icon size={17} color={danger ? '#D9534F' : mock.accent} strokeWidth={1.7} />
          </View>
          <View style={{ flex: 1 }}>
            <T v="bodySm" weight={500} color={danger ? '#D9534F' : colors.ink}>{title}</T>
            {subtitle ? <T v="caption" color={mock.muted}>{subtitle}</T> : null}
          </View>
          {right}
          {!danger ? <ChevronRight size={18} color={mock.line} /> : null}
        </Pressable>
      ))}
    </Panel>
  );
}

/** P-01: профиль (B2C и B2B-вариант). */
export default function Profile() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const qc = useQueryClient();
  const s = useSession();
  const me = useMe();
  const unreadMessages = useChatUnread().data?.count ?? 0;
  const a = me.data;
  const b2b = s.cabinet.kind === 'b2b';
  const { role } = useBusinessRole();

  if (!s.access) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: mock.paper }} contentContainerStyle={{ padding: 24, paddingTop: insets.top + 32, alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <ArtTile name="house" size={88} />
          <ArtTile name="man" size={88} />
          <ArtTile name="plans" size={88} />
        </View>
        <T v="display" center style={{ marginTop: 28, fontSize: 30, lineHeight: 36 }}>Ваш профиль</T>
        <T v="bodySm" center color={mock.muted} style={{ marginTop: 8 }}>Войдите, чтобы сохранять объекты, связываться с авторами, публиковать объявления и получать кирпичи.</T>
        <MockButton title="Войти по номеру" icon={ArrowUpRight} onPress={() => router.push('/auth/phone')} style={{ alignSelf: 'center', marginTop: 20, paddingHorizontal: 24, minHeight: 44 }} />
        <View style={{ alignSelf: 'stretch', marginTop: 28 }}>
          <Menu items={[{ title: 'Язык и город', subtitle: s.cityName, icon: Settings, onPress: () => router.push('/city') }]} />
        </View>
      </ScrollView>
    );
  }

  const logout = async () => {
    try { await post('/auth/logout/', { refresh: s.refresh }, { b2c: true }); } catch { /* офлайн — выходим локально */ }
    await s.logout();
    qc.clear();
    router.replace('/(tabs)');
  };

  const cabinetItems: Item[] = b2b ? [
    { title: 'Клиенты', icon: Users, onPress: () => router.push('/b2b/clients') },
    { title: 'Тарифы и подписка', icon: Receipt, onPress: () => router.push('/b2b/plans') },
    { title: 'Публичный профиль', subtitle: 'Как вас видят клиенты', icon: Briefcase, onPress: () => router.push('/b2b/profile-edit') },
    { title: 'Мои Reels', icon: Play, onPress: () => router.push('/b2b/reels') },
  ] : [
    { title: 'Мои объявления', subtitle: 'Продать или сдать без подписки', icon: FileText, onPress: () => router.push('/my-listings') },
    { title: 'Подбор риелтора', icon: Handshake, onPress: () => router.push('/realtor-request/list') },
    { title: 'История просмотров', icon: Clock, onPress: () => router.push('/history') },
  ];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: mock.paper }} contentContainerStyle={{ padding: 24, paddingTop: insets.top + 16, paddingBottom: 48 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Avatar name={a?.name} uri={a?.avatar_url} size={64} />
        <View style={{ marginLeft: 14, flex: 1 }}>
          <T v="title" numberOfLines={1}>{a?.name || 'Без имени'}</T>
          <T v="caption" color={mock.muted}>{formatPhone(a?.phone)}</T>
        </View>
      </View>
      <MockButton title="Редактировать профиль" icon={ArrowUpRight} onPress={() => router.push('/settings/profile')} style={{ marginTop: 14 }} />

      {/* Кабинет и кошелёк */}
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
        <Panel onPress={() => s.openCabinets(true)} style={st.half}>
          <T v="caption" color={mock.muted} numberOfLines={1}>{b2b ? cabinetTitles[role] : 'Кабинет'}</T>
          <T v="bodySm" weight={600} color={colors.ink} numberOfLines={2}>{b2b ? s.cabinet.title || cabinetTitles[role] : 'Личный'}</T>
          <View style={st.halfFoot}>
            <T v="caption" weight={600} color={mock.accent}>Сменить</T>
            <Art name={b2b ? roleArt[role] : 'house'} size={52} style={st.halfArt} />
          </View>
        </Panel>
        <Panel onPress={() => router.push('/rewards')} style={st.half}>
          <T v="caption" color={mock.muted}>Кирпичи</T>
          <T v="title" style={[tabular, { fontSize: 22, lineHeight: 28 }]}>{num(a?.balance ?? 0)}</T>
          <View style={st.halfFoot}>
            <T v="caption" weight={600} color={mock.accent}>Задания</T>
            <Art name="bricks" size={56} style={st.halfArt} />
          </View>
        </Panel>
      </View>

      <T v="subheading" weight={600} style={st.group}>{b2b ? 'Кабинет' : 'Мои дела'}</T>
      <Menu items={cabinetItems} />

      <T v="subheading" weight={600} style={st.group}>Общее</T>
      <Menu items={[
        { title: 'Сообщения', icon: MessageSquare, right: <ChatBadge count={unreadMessages} />, onPress: () => router.push('/messages') },
        { title: 'Уведомления', icon: Bell, onPress: () => router.push('/notifications') },
        { title: 'Мои покупки и чеки', icon: Receipt, onPress: () => router.push('/settings/purchases') },
        { title: 'Пригласить друга', subtitle: 'Вы и друг получите кирпичи', icon: Gift, onPress: () => router.push('/rewards/referral') },
        ...(!a?.has_pro ? [{ title: 'Я риелтор / агентство / застройщик', subtitle: 'Подключить профессиональную роль', icon: Briefcase, onPress: () => router.push('/role') }] : []),
        { title: 'Настройки', icon: Settings, onPress: () => router.push('/settings') },
      ]} />
      <Menu items={[{ title: 'Выйти', icon: LogOut, onPress: logout, danger: true }]} />
    </ScrollView>
  );
}

const st = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11 },
  divider: { position: 'absolute', top: 0, left: 58, right: 14 },
  icon: { width: 34, height: 34, borderRadius: 17, backgroundColor: mock.tint, alignItems: 'center', justifyContent: 'center' },
  half: { flex: 1, padding: 14, paddingBottom: 10, minHeight: 124, overflow: 'hidden' },
  halfFoot: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  halfArt: { marginRight: -8, marginBottom: -6 },
  group: { marginTop: 24 },
});
