import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ArrowUpRight, MessageSquare } from 'lucide-react-native';
import React from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { get, patch } from '@/api/client';
import { BusinessDashboard } from '@/components/BusinessDashboard';
import { ChatBadge, useChatUnread } from '@/components/ChatNotifications';
import { Art, ArtEmpty, BlockTitle, CabinetHeader, Chip, Fab, Hairline, Panel, RoundCheck, ShortcutTile, StatCard, Tone } from '@/components/MockKit';
import { mock } from '@/components/Mockup';
import { Avatar, ErrorState, ListRow, Loader, Skeleton, T, tabular } from '@/components/ui';
import { cabinetTitles, SOURCE_TAG, useBusinessRole } from '@/lib/cabinet';
import { ago, date, dmy, num, pct, time } from '@/lib/format';
import { useMe, useUnread } from '@/lib/hooks';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

/** R-01: дашборд кабинета. Риелтор — личная воронка; агентство, компания, застройщик — свои сводки. */
export default function Dashboard() {
  const { role, loading, error, retry } = useBusinessRole();
  if (loading) return <View style={{ flex: 1, backgroundColor: mock.paper }}><Loader /></View>;
  if (error) return <View style={{ flex: 1, backgroundColor: mock.paper }}><ErrorState error={error} onRetry={retry} /></View>;
  return role === 'REALTOR' ? <RealtorDashboard /> : <BusinessDashboard role={role} />;
}

const STATS: { key: string; label: string; art: Parameters<typeof Art>[0]['name']; absolute?: boolean }[] = [
  { key: 'impressions', label: 'Показы', art: 'plans' },
  { key: 'views', label: 'Просмотры', art: 'villa' },
  { key: 'contacts', label: 'Обращения', art: 'man', absolute: true },
  { key: 'leads', label: 'Новые лиды', art: 'woman', absolute: true },
];

function RealtorDashboard() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { openCabinets, cabinet } = useSession();
  const me = useMe();
  const unread = useUnread();
  const messages = useChatUnread().data?.count ?? 0;
  const d = useQuery({ queryKey: ['portfolio', cabinet.workspaceId], queryFn: () => get('/analytics/portfolio/', { period: 7 }) });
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
  const firstName = me.data?.name?.trim().split(/\s+/)[0];
  const fill = q ? Math.min(1, q.used / Math.max(q.limit, 1)) : 0;

  return (
    <View style={{ flex: 1, backgroundColor: mock.paper }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: insets.top + 8, paddingBottom: 110 }}
        refreshControl={<RefreshControl refreshing={d.isRefetching} onRefresh={refresh} tintColor={mock.accent} />}>
        <CabinetHeader name={me.data?.name} avatar={me.data?.avatar_url} caption={cabinetTitles.REALTOR}
          title={data?.workspace?.name || cabinet.title || 'Мой кабинет'} onSwitch={() => openCabinets(true)}
          onBell={() => router.push('/notifications')} unread={!!unread.data} />

        <T v="caption" color={mock.muted} style={{ marginTop: 24 }}>Рабочий день риелтора</T>
        <T v="display" style={st.greeting}>{firstName ? `Здравствуйте,\n${firstName}!` : 'Добрый день!'}</T>

        <Panel style={{ marginTop: 16, paddingHorizontal: 12 }}>
          <ListRow title="Сообщения" subtitle="Переписка с клиентами"
            left={<MessageSquare color={mock.accent} size={23} strokeWidth={1.7} />}
            right={<ChatBadge count={messages} />}
            onPress={() => router.push('/messages')} />
        </Panel>

        {/* Тариф и лимит объявлений */}
        {q ? (
          <Panel onPress={() => router.push('/b2b/plans')} style={st.plan}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <T v="caption" color={mock.muted}>{sub ? `Действует до ${dmy(sub.ends_at)}` : 'Подписка не подключена'}</T>
                <T v="heading">{sub ? `Тариф ${sub.plan_name}` : 'Выбрать тариф'}</T>
              </View>
              <Art name="bricks" size={58} style={{ marginVertical: -8 }} />
            </View>
            <View style={st.track}><View style={[st.fill, { width: `${fill * 100}%` }]} /></View>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
              <T v="caption" color={colors.ink} style={[tabular, { flex: 1 }]}>{q.used} из {q.limit} объявлений</T>
              <T v="caption" weight={600} color={mock.accent}>{sub ? 'Продлить' : 'Подключить'}</T>
              <ArrowUpRight size={13} color={mock.accent} style={{ marginLeft: 2 }} />
            </View>
          </Panel>
        ) : <Skeleton h={112} r={14} style={{ marginTop: 18 }} />}

        <View style={st.shortcuts}>
          <ShortcutTile art="house" title="Новый объект" onPress={() => router.push('/b2b/property/new')} />
          <ShortcutTile art="man" title="Новый лид" onPress={() => router.push('/b2b/new-lead')} />
          <ShortcutTile art="woman" title="Клиенты" onPress={() => router.push('/b2b/clients')} />
          <ShortcutTile art="plan" title="Мои Reels" onPress={() => router.push('/b2b/reels')} />
        </View>

        <BlockTitle title="За 7 дней" caption={data ? `${date(data.from)} — ${date(data.to)}` : undefined} />
        {d.error ? <ErrorState error={d.error} onRetry={d.refetch} /> : (
          <View style={st.grid}>
            {STATS.map(({ key, label, art, absolute }) => {
              const cur = data?.current?.[key] ?? 0;
              const prev = data?.previous?.[key] ?? 0;
              const p = pct(cur, prev);
              const delta = p.tone === 'flat' ? 'без изменений' : absolute ? `${cur - prev >= 0 ? '+' : ''}${cur - prev}` : `${p.text} к неделе`;
              const t: Tone = p.tone === 'up' ? 'green' : p.tone === 'down' ? 'red' : 'muted';
              return <StatCard key={key} label={label} art={art} delta={data ? delta : undefined} deltaTone={t}
                value={data ? num(cur) : <Skeleton w={80} h={34} style={{ marginTop: 4 }} />} />;
            })}
          </View>
        )}

        <BlockTitle title="Новые лиды" action={`Все${data?.new_leads_open ? ` ${data.new_leads_open}` : ''}`} onAction={() => router.push('/cabinet/leads')} />
        {leads.data?.results?.length ? (
          <Panel>
            {leads.data.results.map((l: any, i: number) => (
              <Pressable key={l.id} onPress={() => router.push(`/b2b/lead/${l.id}`)} style={({ pressed }) => [st.lead, pressed && { opacity: 0.7 }]}>
                {i > 0 ? <Hairline style={st.divider} /> : null}
                <Avatar name={l.contact.name} size={44} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <T v="body" weight={600} color={colors.ink} style={{ flex: 1 }} numberOfLines={1}>{l.contact.name}</T>
                    <T v="caption" color={mock.muted}>{ago(l.created_at)}</T>
                  </View>
                  <T v="caption" color={mock.muted} numberOfLines={1}>{l.summary || l.listing_title || l.property_title || 'Без описания'}</T>
                  <View style={{ flexDirection: 'row', gap: 6, marginTop: 7 }}>
                    <Chip label={SOURCE_TAG[l.source] || l.source_label} t="blue" />
                    <Chip label="Новый" t="accent" />
                  </View>
                </View>
              </Pressable>
            ))}
          </Panel>
        ) : leads.isLoading ? <Skeleton h={88} r={14} /> : (
          <Panel style={st.emptyRow}>
            <Art name="garden" size={48} />
            <View style={{ flex: 1 }}>
              <T v="body" weight={600} color={colors.ink}>Новых лидов нет</T>
              <T v="caption" color={mock.muted}>Отличная работа — все обращения разобраны</T>
            </View>
          </Panel>
        )}

        <BlockTitle title="Задачи на сегодня" action={tasks.data ? `${tasks.data.counts.today_done} из ${tasks.data.counts.today}` : undefined}
          onAction={() => router.push('/cabinet/tasks')} />
        {tasks.data?.results?.length ? (
          <Panel>
            {tasks.data.results.map((t: any, i: number) => (
              <View key={t.id} style={st.task}>
                {i > 0 ? <Hairline style={st.divider} /> : null}
                <RoundCheck checked={t.done} onPress={() => toggleTask(t)} />
                <Pressable style={{ flex: 1, marginLeft: 12 }} onPress={() => t.lead && router.push(`/b2b/lead/${t.lead}`)}>
                  <T v="bodySm" weight={500} color={t.done ? mock.muted : colors.ink}
                    style={t.done ? { textDecorationLine: 'line-through' } : undefined}>{t.title}</T>
                  <T v="caption" color={mock.muted}>{[time(t.due_at), t.lead_name || t.contact_name].filter(Boolean).join(' · ')}</T>
                </Pressable>
              </View>
            ))}
          </Panel>
        ) : tasks.isLoading ? <Skeleton h={64} r={14} /> : (
          <ArtEmpty art="cottage" title="Свободный день" text="На сегодня задач нет — запланируйте показ или звонок" action="Добавить задачу" onAction={() => router.push('/cabinet/tasks')} />
        )}
      </ScrollView>
      <Fab label="Зафиксировать обращение" onPress={() => router.push('/b2b/new-lead')} />
    </View>
  );
}

const st = StyleSheet.create({
  greeting: { marginTop: 2, fontSize: 34, lineHeight: 38 },
  plan: { marginTop: 18, padding: 16 },
  track: { height: 7, borderRadius: 4, backgroundColor: mock.track, marginTop: 14, overflow: 'hidden' },
  fill: { height: 7, borderRadius: 4, backgroundColor: mock.accent },
  shortcuts: { flexDirection: 'row', gap: 8, marginTop: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  lead: { flexDirection: 'row', padding: 14 },
  task: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12 },
  divider: { position: 'absolute', top: 0, left: 14, right: 14 },
  emptyRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
});
