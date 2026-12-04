import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Bell, Check, ChevronDown, Plus } from 'lucide-react-native';
import React from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { get, patch } from '@/api/client';
import { Avatar, ErrorState, Skeleton, T, Tag, tabular } from '@/components/ui';
import { ago, date, dmy, num, pct, time } from '@/lib/format';
import { useMe, useUnread } from '@/lib/hooks';
import { useSession } from '@/stores/session';
import { colors, radius } from '@/theme/tokens';

const SOURCE_TAG: Record<string, string> = {
  CATALOG_CALL: 'Звонок', CATALOG_WHATSAPP: 'WhatsApp', CATALOG_TELEGRAM: 'Telegram', REELS: 'Reels',
  REALTOR_REQUEST: 'Подбор риелтора', MANUAL: 'Вручную', RECOMMENDATION: 'Рекомендация', COMPLEX_FORM: 'Форма ЖК',
};

/** R-01: дашборд риелтора — тариф и лимит, показатели за 7 дней, новые лиды, задачи на сегодня. */
export default function Dashboard() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { openCabinets } = useSession();
  const me = useMe();
  const unread = useUnread();
  const d = useQuery({ queryKey: ['portfolio'], queryFn: () => get('/analytics/portfolio/', { period: 7 }) });
  const leads = useQuery({ queryKey: ['leads', 'NEW', 'dash'], queryFn: () => get('/crm/leads/', { stage: 'NEW', page_size: 3 }) });
  const tasks = useQuery({ queryKey: ['tasks', 'dash-today'], queryFn: () => get('/crm/tasks/', { filter: 'today' }) });
  const refresh = () => { d.refetch(); leads.refetch(); tasks.refetch(); unread.refetch(); };
  const toggleTask = async (t: any) => {
    await patch(`/crm/tasks/${t.id}/`, { done: !t.done });
    qc.invalidateQueries({ queryKey: ['tasks'] });
  };
  const data = d.data;
  const q = data?.quota;
  const sub = data?.subscription;

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, paddingBottom: 120 }} refreshControl={<RefreshControl refreshing={d.isRefetching} onRefresh={refresh} tintColor={colors.ember} />}>
        {/* Шапка: кабинет */}
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Avatar name={me.data?.name} uri={me.data?.avatar_url} size={60} />
          <Pressable onPress={() => openCabinets(true)} style={{ flex: 1, marginLeft: 16 }} accessibilityLabel="Сменить кабинет">
            <T v="body" color={colors.graphite}>Кабинет риелтора</T>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <T v="title" numberOfLines={1} style={{ flexShrink: 1, fontSize: 26 }}>{data?.workspace?.name || '…'}</T>
              <ChevronDown color={colors.ink} size={22} style={{ marginLeft: 6 }} />
            </View>
          </Pressable>
          <Pressable onPress={() => router.push('/notifications')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Уведомления">
            <Bell color={colors.ink} size={26} strokeWidth={1.75} />
            {unread.data ? <View style={st.dot} /> : null}
          </Pressable>
        </View>

        {/* Тариф и лимит */}
        {q ? (
          <Pressable onPress={() => router.push('/b2b/plans')} style={st.plan}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <T v="subheading" weight={600} color={colors.paper} style={{ flex: 1 }}>
                {sub ? `Тариф ${sub.plan_name} · до ${dmy(sub.ends_at)}` : 'Без тарифа · подключить'}
              </T>
              <T v="subheading" color={colors.mist} style={tabular}>{q.used} / {q.limit} объявлений</T>
            </View>
            <View style={{ height: 6, backgroundColor: colors.track, borderRadius: 3, marginTop: 16, overflow: 'hidden' }}>
              <View style={{ width: `${Math.min(100, (q.used / Math.max(q.limit, 1)) * 100)}%`, height: 6, backgroundColor: colors.ember, borderRadius: 3 }} />
            </View>
          </Pressable>
        ) : <Skeleton h={90} r={20} style={{ marginTop: 20 }} />}

        {/* За 7 дней */}
        <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 32 }}>
          <T v="title" style={{ flex: 1, fontSize: 28 }}>За 7 дней</T>
          {data ? <T v="body" color={colors.graphite}>{date(data.from)} — {date(data.to)}</T> : null}
        </View>
        {d.error ? <ErrorState error={d.error} onRetry={d.refetch} /> : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 16 }}>
            {([['impressions', 'Показы', true], ['views', 'Просмотры'], ['contacts', 'Обращения'], ['leads', 'Новые лиды']] as [string, string, boolean?][]).map(([k, label, long]) => {
              const cur = data?.current?.[k] ?? 0;
              const p = pct(cur, data?.previous?.[k] ?? 0);
              const text = p.tone === 'flat' ? 'без изменений' : k === 'contacts' || k === 'leads' ? `${cur - (data?.previous?.[k] ?? 0) >= 0 ? '+' : ''}${cur - (data?.previous?.[k] ?? 0)}` : long ? `${p.text} к прошлой неделе` : p.text;
              return (
                <View key={k} style={st.tile}>
                  <T v="body" color={colors.graphite}>{label}</T>
                  {data ? <T v="display" style={[tabular, { fontSize: 38, lineHeight: 48, marginTop: 6 }]}>{num(cur)}</T> : <Skeleton w={90} h={40} style={{ marginTop: 6 }} />}
                  <T v="body" color={p.tone === 'up' ? colors.success : p.tone === 'down' ? colors.danger : colors.graphite} style={{ fontSize: 15 }}>{data ? text : ''}</T>
                </View>
              );
            })}
          </View>
        )}

        {/* Новые лиды */}
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 32 }}>
          <T v="title" style={{ flex: 1, fontSize: 28 }}>Новые лиды</T>
          <Pressable onPress={() => router.push('/cabinet/leads')} hitSlop={8}><T v="subheading">Все {data?.new_leads_open ?? ''}</T></Pressable>
        </View>
        {(leads.data?.results || []).map((l: any, i: number) => (
          <Pressable key={l.id} onPress={() => router.push(`/b2b/lead/${l.id}`)} style={[st.lead, i > 0 && { borderTopWidth: 1, borderTopColor: colors.fog }]}>
            <Avatar name={l.contact.name} size={56} />
            <View style={{ flex: 1, marginLeft: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <T v="heading" style={{ flex: 1 }} numberOfLines={1}>{l.contact.name}</T>
                <T v="body" color={colors.graphite}>{ago(l.created_at)}</T>
              </View>
              <T v="body" color={colors.graphite} numberOfLines={1}>{l.summary || l.listing_title || l.property_title}</T>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <Tag label={SOURCE_TAG[l.source] || l.source_label} />
                <Tag label="Новый" tone="ember" />
              </View>
            </View>
          </Pressable>
        ))}
        {leads.data && !leads.data.results.length ? <T v="bodySm" style={{ marginTop: 12 }}>Новых лидов нет — отличная работа!</T> : null}

        {/* Задачи на сегодня */}
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 32 }}>
          <T v="title" style={{ flex: 1, fontSize: 28 }}>Задачи на сегодня</T>
          {tasks.data ? <T v="subheading" color={colors.graphite}>{tasks.data.counts.today_done} из {tasks.data.counts.today}</T> : null}
        </View>
        {(tasks.data?.results || []).map((t: any) => (
          <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14 }}>
            <Pressable onPress={() => toggleTask(t)} hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked: t.done }}
              style={[st.check, t.done && { backgroundColor: colors.ember, borderColor: colors.ember }]}>
              {t.done ? <Check color={colors.paper} size={18} strokeWidth={3} /> : null}
            </Pressable>
            <Pressable style={{ flex: 1, marginLeft: 16 }} onPress={() => t.lead && router.push(`/b2b/lead/${t.lead}`)}>
              <T v="subheading" style={t.done ? { textDecorationLine: 'line-through', color: colors.steel } : undefined}>{t.title}</T>
              <T v="body" color={colors.graphite}>{[time(t.due_at), t.lead_name || t.contact_name].filter(Boolean).join(' · ')}</T>
            </Pressable>
          </View>
        ))}
      </ScrollView>
      <Pressable onPress={() => router.push('/b2b/new-lead')} style={[st.fab, { bottom: 24 }]} accessibilityLabel="Зафиксировать обращение">
        <Plus color={colors.paper} size={34} strokeWidth={2} />
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  dot: { position: 'absolute', top: 8, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.ember },
  plan: { marginTop: 20, backgroundColor: colors.carbon, borderRadius: 20, padding: 20, paddingBottom: 18, borderWidth: 1, borderColor: colors.carbon },
  tile: { width: '47.8%', backgroundColor: colors.fog, borderRadius: 20, padding: 20 },
  lead: { flexDirection: 'row', paddingVertical: 16 },
  check: { width: 32, height: 32, borderRadius: 8, borderWidth: 1.5, borderColor: colors.mist, alignItems: 'center', justifyContent: 'center' },
  fab: { position: 'absolute', right: 16, width: 80, height: 80, borderRadius: 24, backgroundColor: colors.ember, alignItems: 'center', justifyContent: 'center' },
});
