import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import {
  BadgeCheck, Bell, BrickWall, CheckCheck, CircleAlert, CreditCard, EyeOff, Gift, Handshake, Megaphone, MessageCircle, ShieldCheck,
  TrendingDown, UserPlus, Users,
} from 'lucide-react-native';
import React, { useMemo } from 'react';
import { ActivityIndicator, SectionList, StyleSheet, View } from 'react-native';

import { get, post } from '@/api/client';
import { Pressable } from '@/components/Pressable';
import { EmptyState, Header, IconButton, Loader, Screen, T } from '@/components/ui';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

type Kind = { icon: typeof Bell; fg: string; bg: string };

const BLUE = { fg: '#2B6EB5', bg: '#DFECF9' };
const EMBER = { fg: colors.ember, bg: colors.emberTint };
const GREEN = { fg: colors.success, bg: colors.successTint };
const RED = { fg: colors.danger, bg: colors.dangerTint };
const GREY = { fg: colors.graphite, bg: colors.fog };

/** Иконка и цвет по типу события: как в «Уведомлениях» iOS — сначала понятно, откуда пришло. */
function kindOf(type: string): Kind {
  const map: Record<string, Kind> = {
    bonus_earned: { icon: BrickWall, ...EMBER },
    bonus_spent: { icon: BrickWall, ...GREY },
    bonus_referral: { icon: Gift, ...EMBER },
    chat_message: { icon: MessageCircle, ...BLUE },
    lead_new: { icon: UserPlus, ...BLUE },
    lead_assigned: { icon: Users, ...BLUE },
    listing_approved: { icon: BadgeCheck, ...GREEN },
    listing_rejected: { icon: CircleAlert, ...RED },
    listing_hidden: { icon: EyeOff, ...GREY },
    price_drop: { icon: TrendingDown, ...GREEN },
    payment_ok: { icon: CreditCard, ...GREEN },
    payment_refund: { icon: CreditCard, ...GREY },
    consent_request: { icon: ShieldCheck, ...BLUE },
    contact_transfer: { icon: ShieldCheck, ...BLUE },
    broadcast: { icon: Megaphone, ...EMBER },
  };
  if (map[type]) return map[type];
  if (type.startsWith('exchange')) return { icon: Handshake, ...EMBER };
  if (type.startsWith('role')) return { icon: BadgeCheck, ...GREEN };
  return { icon: Bell, ...GREY };
}

const DAY = 86_400_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

function dayTitle(iso: string) {
  const d = new Date(iso);
  const diff = Math.round((startOfDay(new Date()) - startOfDay(d)) / DAY);
  if (diff <= 0) return 'Сегодня';
  if (diff === 1) return 'Вчера';
  const s = d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
  return diff < 7 ? `${d.toLocaleDateString('ru-RU', { weekday: 'long' })}, ${s}`.replace(/^./, (c) => c.toUpperCase()) : s;
}

function timeOf(iso: string) {
  const d = new Date(iso);
  const mins = Math.floor((Date.now() - d.getTime()) / 60_000);
  if (mins < 1) return 'сейчас';
  if (mins < 60) return `${mins} мин`;
  return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

/** C-30: центр уведомлений. Тап открывает тот же маршрут, что и push; при другой роли — сначала смена кабинета. */
export default function Notifications() {
  const router = useRouter();
  const qc = useQueryClient();
  const { cabinet, openCabinets } = useSession();
  const q = useInfiniteQuery({
    queryKey: ['notifications', cabinet.kind],
    queryFn: ({ pageParam }) => get('/me/notifications/', { cursor: pageParam, cabinet: cabinet.kind }, { b2c: true }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (l: any) => l.next || undefined,
  });
  const items = useMemo(() => q.data?.pages.flatMap((p: any) => p.results) ?? [], [q.data]);
  const sections = useMemo(() => {
    const out: { title: string; data: any[] }[] = [];
    for (const n of items) {
      const title = dayTitle(n.created_at);
      if (out[out.length - 1]?.title === title) out[out.length - 1].data.push(n);
      else out.push({ title, data: [n] });
    }
    return out;
  }, [items]);
  const unread = items.some((n: any) => !n.read_at);

  const readAll = async () => {
    await post('/me/notifications/read-all/', {}, { b2c: true });
    qc.invalidateQueries({ queryKey: ['notifications'] });
  };
  const open = async (n: any) => {
    post('/me/notifications/read-all/', { ids: [n.id] }, { b2c: true }).then(() => qc.invalidateQueries({ queryKey: ['notifications'] }));
    if (n.cabinet !== cabinet.kind) { openCabinets(true); return; }
    if (n.deep_link) router.push(n.deep_link);
  };

  return (
    <Screen scroll={false} header={<Header title="Уведомления" right={unread ? (
      <IconButton label="Отметить все прочитанными" onPress={readAll}><CheckCheck color={colors.ember} size={22} strokeWidth={2} /></IconButton>
    ) : null} />}>
      {q.isLoading ? <Loader /> : (
        <SectionList
          sections={sections}
          keyExtractor={(n: any) => n.id}
          refreshing={q.isRefetching}
          onRefresh={q.refetch}
          stickySectionHeadersEnabled={false}
          onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32, flexGrow: 1 }}
          renderSectionHeader={({ section }) => <T v="subheading" weight={600} style={st.day}>{section.title}</T>}
          renderItem={({ item: n, index, section }) => {
            const k = kindOf(n.type || '');
            const Icon = k.icon;
            const first = index === 0;
            const last = index === section.data.length - 1;
            return (
              <Pressable onPress={() => open(n)} feedback="highlight"
                style={[st.row, !n.body && { alignItems: 'center' }, first && st.first, last && st.last]}
                accessibilityRole="button" accessibilityLabel={`${n.read_at ? '' : 'Новое. '}${n.title}. ${n.body || ''}`}>
                <View style={[st.icon, !n.body && { marginTop: 0 }, { backgroundColor: k.bg }]}><Icon color={k.fg} size={20} strokeWidth={2} /></View>
                <View style={[st.content, !last && st.divider]}>
                  <View style={st.top}>
                    <T v="body" weight={n.read_at ? 500 : 600} numberOfLines={1} style={{ flex: 1 }}>{n.title}</T>
                    <T v="caption" color={colors.steel} style={st.time}>{timeOf(n.created_at)}</T>
                    {/* Место под точку есть всегда — правый край времени одинаковый у прочитанных и новых. */}
                    <View style={st.dotSlot}>{!n.read_at ? <View style={st.dot} /> : null}</View>
                  </View>
                  {n.body ? <T v="bodySm" numberOfLines={3} style={st.body}>{n.body}</T> : null}
                </View>
              </Pressable>
            );
          }}
          ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator color={colors.ember} style={{ marginTop: 16 }} /> : undefined}
          ListEmptyComponent={<EmptyState icon={<Bell color={colors.steel} size={48} strokeWidth={1.5} />} title="Пока тихо" text="Здесь появятся новости по объявлениям, лидам и бонусам" />}
        />
      )}
    </Screen>
  );
}

const st = StyleSheet.create({
  // Заголовок дня выровнен по левому краю иконок в карточке.
  day: { marginTop: 24, marginBottom: 8, marginLeft: 14 },
  row: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: colors.paper, paddingLeft: 14, minHeight: 64 },
  first: { borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  last: { borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  content: { flex: 1, alignSelf: 'stretch', justifyContent: 'center', marginLeft: 12, paddingVertical: 12, paddingRight: 10 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  top: { flexDirection: 'row', alignItems: 'center', minHeight: 24 },
  time: { marginLeft: 8 },
  dotSlot: { width: 14, alignItems: 'flex-end', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.ember },
  body: { marginTop: 2, marginRight: 14 },
});
