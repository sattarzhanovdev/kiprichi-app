import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Href, useRouter } from 'expo-router';
import { ArrowUpRight } from 'lucide-react-native';
import React from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { get } from '@/api/client';
import { useChatUnread } from '@/components/ChatNotifications';
import { Art, ArtEmpty, ArtName, ArtTile, BlockTitle, CabinetHeader, Chip, Hairline, NavRow, Panel, ShortcutTile } from '@/components/MockKit';
import { mock } from '@/components/Mockup';
import { Avatar, ErrorState, Skeleton, T, tabular } from '@/components/ui';
import { cabinetTitles } from '@/lib/cabinet';
import { num, plural, STAGES } from '@/lib/format';
import { useMe, useUnread } from '@/lib/hooks';
import { BusinessRole, useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';
import { Pressable } from './Pressable';

type CompanyRole = Exclude<BusinessRole, 'REALTOR'>;
export type DevelopmentProject = {
  id: string; name: string; city: string; address: string; cover: string | null;
  deadline: string; status: string; buildings: number; layouts: number;
};
type Overview = {
  workspace: { name: string };
  overview: {
    stages: Record<string, number>;
    can_view_leads: boolean;
    team_count?: number;
    team?: { id: string; name: string; role: string }[];
    published?: number;
    pending?: number;
    project_count?: number;
    layouts?: number;
    units_free?: number;
    project_requests?: number;
    projects?: DevelopmentProject[];
  };
  top_listings: { id: string; title: string; views: number; favorites: number; status: string }[];
};

const roleCopy: Record<CompanyRole, { caption: string; title: string; hero: string; art: ArtName }> = {
  AGENCY: { caption: 'Команда и клиенты', title: 'Работа\nагентства', hero: 'Команда в цифрах', art: 'office' },
  COMPANY: { caption: 'Объекты и сделки', title: 'Управление\nпортфелем', hero: 'Портфель компании', art: 'terrace' },
  DEVELOPER: { caption: 'Стройка и продажи', title: 'Проекты\nзастройщика', hero: 'Портфель застройщика', art: 'building' },
};

const memberTitle: Record<string, string> = {
  OWNER: 'Руководитель', MANAGER: 'Менеджер', REALTOR: 'Риелтор', ASSISTANT: 'Ассистент', OBSERVER: 'Наблюдатель',
};

const FUNNEL = ['NEW', 'FIRST_CONTACT', 'VIEWING', 'NEGOTIATION', 'WON', 'LOST'];

export function ProjectRow({ project }: { project: DevelopmentProject }) {
  const router = useRouter();
  const published = project.status === 'PUBLISHED';
  return (
    <Panel onPress={published ? () => router.push(`/complex/${project.id}`) : undefined} style={styles.project}>
      {project.cover ? <Image source={project.cover} style={styles.projectImage} contentFit="cover" /> :
        <ArtTile name="building" size={76} style={{ backgroundColor: mock.paper }} />}
      <View style={{ flex: 1, gap: 2 }}>
        <T v="body" weight={600} color={colors.ink} numberOfLines={1}>{project.name}</T>
        <T v="caption" color={mock.muted} numberOfLines={1}>{[project.city, project.address].filter(Boolean).join(', ')}</T>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
          <Chip label={`${project.buildings} корп. · ${project.layouts} планир.`} />
          <Chip label={published ? project.deadline || 'В каталоге' : 'Внутренний'} t={published ? 'green' : 'muted'} />
        </View>
      </View>
      {published ? <View style={styles.arrow}><ArrowUpRight size={14} color={mock.muted} /></View> : null}
    </Panel>
  );
}

export function BusinessDashboard({ role }: { role: CompanyRole }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const cabinet = useSession((state) => state.cabinet);
  const openCabinets = useSession((state) => state.openCabinets);
  const me = useMe();
  const unread = useUnread();
  const messages = useChatUnread().data?.count ?? 0;
  const query = useQuery({
    queryKey: ['portfolio', cabinet.workspaceId],
    queryFn: () => get<Overview>('/analytics/portfolio/', { period: 7 }),
  });
  const copy = roleCopy[role];
  const data = query.data;
  const overview = data?.overview;
  const teamSize = overview?.team_count ?? overview?.team?.length ?? 0;
  const stages = overview?.stages ?? {};
  const leadsOk = !!overview?.can_view_leads;
  const metrics: [string, number | undefined][] = role === 'AGENCY' ? [
    ['в команде', overview?.team_count], ['новые заявки', leadsOk ? stages.NEW ?? 0 : undefined],
    ['на показе', leadsOk ? stages.VIEWING ?? 0 : undefined],
  ] : role === 'COMPANY' ? [
    ['в каталоге', overview?.published], ['на модерации', overview?.pending],
    ['сделок', leadsOk ? stages.WON ?? 0 : undefined],
  ] : [
    ['ЖК', overview?.project_count], ['планировок', overview?.layouts], ['свободно', overview?.units_free],
  ];
  const tiles: { art: ArtName; title: string; to: Href; leads?: boolean }[] = role === 'AGENCY' ? [
    { art: 'man', title: 'Заявки', to: '/cabinet/leads', leads: true },
    { art: 'woman', title: 'Клиенты', to: '/b2b/clients', leads: true },
    { art: 'house', title: 'Объекты', to: '/cabinet/objects' },
    { art: 'bricks', title: 'Тарифы', to: '/b2b/plans' },
  ] : role === 'COMPANY' ? [
    { art: 'man', title: 'Сделки', to: '/cabinet/leads', leads: true },
    { art: 'shop', title: 'Портфель', to: '/cabinet/objects' },
    { art: 'house', title: 'Новый объект', to: '/b2b/property/new' },
    { art: 'bricks', title: 'Тарифы', to: '/b2b/plans' },
  ] : [
    { art: 'building', title: 'Мои ЖК', to: '/cabinet/projects' },
    { art: 'man', title: 'Заявки по ЖК', to: { pathname: '/cabinet/leads', params: { source: 'COMPLEX_FORM' } }, leads: true },
    { art: 'plans', title: 'Объекты', to: '/cabinet/objects' },
    { art: 'bricks', title: 'Тарифы', to: '/b2b/plans' },
  ];
  const funnelMax = Math.max(1, ...FUNNEL.map((k) => stages[k] ?? 0));

  return (
    <View style={{ flex: 1, backgroundColor: mock.paper }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: insets.top + 8, paddingBottom: 48 }}
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => { void query.refetch(); void unread.refetch(); }} tintColor={mock.accent} />}>
        <CabinetHeader name={data?.workspace.name || cabinet.title} avatar={me.data?.avatar_url} caption={cabinetTitles[role]}
          title={data?.workspace.name || cabinet.title || cabinetTitles[role]} onSwitch={() => openCabinets(true)}
          onMessages={() => router.push('/messages')} messages={messages}
          onBell={() => router.push('/notifications')} unread={!!unread.data} />

        <T v="caption" color={mock.muted} style={{ marginTop: 24 }}>{copy.caption}</T>
        <T v="display" style={styles.title}>{copy.title}</T>

        {query.error ? <ErrorState error={query.error} onRetry={query.refetch} /> : <>
          {/* Сводка роли */}
          <Panel style={styles.hero}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <T v="caption" color={mock.muted}>Сводка</T>
                <T v="heading" numberOfLines={2}>{copy.hero}</T>
              </View>
              <Art name={copy.art} size={78} style={{ marginVertical: -10, marginRight: -6 }} />
            </View>
            <View style={styles.metrics}>
              {overview ? metrics.filter(([, value]) => value !== undefined).map(([label, value]) => (
                <View key={label} style={styles.metric}>
                  <T v="title" style={[tabular, { fontSize: 24 }]}>{num(value)}</T>
                  <T v="caption" color={mock.muted} numberOfLines={1}>{label}</T>
                </View>
              )) : [0, 1, 2].map((i) => <Skeleton key={i} h={58} r={12} style={{ flex: 1 }} />)}
            </View>
          </Panel>

          <View style={styles.shortcuts}>
            {tiles.filter((tile) => !tile.leads || leadsOk).map((tile) => (
              <ShortcutTile key={tile.title} art={tile.art} title={tile.title} onPress={() => router.push(tile.to)} />
            ))}
          </View>

          {!overview ? <Skeleton h={160} r={14} style={{ marginTop: 28 }} /> : role === 'AGENCY' ? <>
            {overview.team?.length ? <>
              <BlockTitle title="Команда" caption={`${teamSize} ${plural(teamSize, ['сотрудник', 'сотрудника', 'сотрудников'])}`} />
              <Panel>
                {overview.team.map((member, i) => (
                  <View style={styles.member} key={member.id}>
                    {i > 0 ? <Hairline style={styles.divider} /> : null}
                    <Avatar name={member.name} size={40} />
                    <View style={{ flex: 1 }}>
                      <T v="bodySm" weight={600} color={colors.ink} numberOfLines={1}>{member.name || 'Сотрудник'}</T>
                    </View>
                    <View style={{ justifyContent: 'center' }}><Chip label={memberTitle[member.role] || member.role} t={member.role === 'OWNER' ? 'accent' : 'muted'} /></View>
                  </View>
                ))}
              </Panel>
            </> : null}
            <BlockTitle title="Работа с клиентами" />
            {leadsOk ? <>
              <NavRow art="man" title="Новые заявки" detail="Ожидают первого ответа" badge={stages.NEW || undefined} onPress={() => router.push('/cabinet/leads')} />
              <NavRow art="woman" title="Клиенты агентства" detail="Контакты, история и подборки" onPress={() => router.push('/b2b/clients')} />
            </> : null}
            <NavRow art="cottage" title="Задачи" detail="Показы, звонки и встречи команды" onPress={() => router.push('/cabinet/tasks')} />
          </> : role === 'COMPANY' ? <>
            {leadsOk ? <>
              <BlockTitle title="Воронка сделок" action="Все" onAction={() => router.push('/cabinet/leads')} />
              <Panel style={{ paddingVertical: 6 }}>
                {FUNNEL.map((stage) => {
                  const value = stages[stage] ?? 0;
                  return (
                    <Pressable key={stage} accessibilityRole="button" style={({ pressed }) => [styles.funnelRow, pressed && { opacity: 0.6 }]}
                      onPress={() => router.push({ pathname: '/cabinet/leads', params: { stage } })}>
                      <T v="caption" color={colors.ink} style={{ width: 112 }} numberOfLines={1}>{STAGES[stage]}</T>
                      <View style={styles.funnelTrack}>
                        <View style={[styles.funnelFill, { width: `${(value / funnelMax) * 100}%` },
                          stage === 'WON' && { backgroundColor: '#7DBE6A' }, stage === 'LOST' && { backgroundColor: mock.line }]} />
                      </View>
                      <T v="caption" weight={600} color={colors.ink} style={[tabular, { width: 28, textAlign: 'right' }]}>{value}</T>
                    </Pressable>
                  );
                })}
              </Panel>
            </> : null}
            <BlockTitle title="Объекты портфеля" action="Весь портфель" onAction={() => router.push('/cabinet/objects')} />
            {data.top_listings.filter((listing) => listing.status === 'PUBLISHED').slice(0, 4).map((listing, i) => (
              <NavRow key={listing.id} art={(['building', 'terrace', 'villa', 'duplex'] as const)[i % 4]} title={listing.title || 'Объект'}
                detail={`${num(listing.views)} просмотров · ${num(listing.favorites)} в избранном`} onPress={() => router.push(`/listing/${listing.id}`)} />
            ))}
            {!data.top_listings.some((listing) => listing.status === 'PUBLISHED') ?
              <ArtEmpty art="shop" title="В каталоге пока пусто" text="Опубликуйте объект — здесь появится его статистика" action="Добавить объект" onAction={() => router.push('/b2b/property/new')} /> : null}
          </> : <>
            <BlockTitle title="Жилые комплексы" action={overview.projects?.length ? 'Все' : undefined} onAction={() => router.push('/cabinet/projects')} />
            {overview.projects?.length ? overview.projects.map((project) => <ProjectRow key={project.id} project={project} />) :
              <ArtEmpty art="building" title="Пока нет ЖК" text="Добавьте жилой комплекс в панели застройщика — он появится здесь" />}
            {leadsOk ? <>
              <BlockTitle title="Заявки по ЖК" />
              <NavRow art="man" title="Открыть заявки" detail={`Всего заявок: ${num(overview.project_requests)}`}
                badge={overview.project_requests || undefined}
                onPress={() => router.push({ pathname: '/cabinet/leads', params: { source: 'COMPLEX_FORM' } })} />
            </> : null}
            <NavRow art="plans" title="Объекты в работе" detail="Квартиры и коммерция в CRM" onPress={() => router.push('/cabinet/objects')} />
          </>}
        </>}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { marginTop: 2, fontSize: 34, lineHeight: 38 },
  hero: { marginTop: 18, padding: 16 },
  metrics: { flexDirection: 'row', gap: 8, marginTop: 14 },
  metric: { flex: 1, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: mock.paper },
  shortcuts: { flexDirection: 'row', gap: 8, marginTop: 12 },
  member: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11 },
  divider: { position: 'absolute', top: 0, left: 14, right: 14 },
  funnelRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 9 },
  funnelTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: mock.track, overflow: 'hidden' },
  funnelFill: { height: 8, borderRadius: 4, backgroundColor: mock.accent },
  project: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingRight: 14, marginBottom: 8 },
  projectImage: { width: 76, height: 76, borderRadius: 12, backgroundColor: mock.track },
  arrow: { width: 26, height: 26, borderRadius: 13, borderWidth: StyleSheet.hairlineWidth, borderColor: mock.line, alignItems: 'center', justifyContent: 'center' },
});
