import { useQuery } from '@tanstack/react-query';
import { Tabs } from 'expo-router';
import { Building2, FileText, LayoutGrid, ListChecks, SquareCheckBig, User } from 'lucide-react-native';
import React from 'react';
import type { ColorValue } from 'react-native';


import { get } from '@/api/client';
import { TabBar } from '@/components/TabBar';
import { useBusinessRole } from '@/lib/cabinet';
import { useSession } from '@/stores/session';

/** Таббар B2B: Дашборд · Объекты · Лиды · Задачи · Профиль. */
export default function B2BTabs() {
  const { role, loading } = useBusinessRole();
  const workspaceId = useSession((state) => state.cabinet.workspaceId);
  const developer = role === 'DEVELOPER';
  const leads = useQuery({ queryKey: ['leads-new-count', workspaceId], queryFn: () => get('/crm/leads/', { stage: 'NEW', page_size: 1 }).then((r) => r.counts?.NEW as number), refetchInterval: 60_000, enabled: !!workspaceId && !loading });
  const icon = (Icon: typeof Building2) => function CabinetTabIcon({ color }: { color: ColorValue | null }) {
    return <Icon color={color ?? undefined} size={22} strokeWidth={1.7} />;
  };
  return (
    <Tabs tabBar={(p) => <TabBar {...p} dark={false} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: role === 'REALTOR' ? 'Дашборд' : 'Сводка', tabBarIcon: icon(LayoutGrid) }} />
      <Tabs.Screen name="projects" options={{ title: 'Проекты', href: developer ? '/cabinet/projects' : null, tabBarIcon: icon(Building2) }} />
      <Tabs.Screen name="objects" options={{ title: role === 'COMPANY' ? 'Портфель' : 'Объекты', href: developer ? null : '/cabinet/objects', tabBarIcon: icon(FileText) }} />
      <Tabs.Screen name="leads" options={{ title: role === 'COMPANY' ? 'Сделки' : role === 'REALTOR' ? 'Лиды' : 'Заявки', tabBarIcon: icon(ListChecks), tabBarBadge: leads.data || undefined }} />
      <Tabs.Screen name="tasks" options={{ title: 'Задачи', tabBarIcon: icon(SquareCheckBig) }} />
      <Tabs.Screen name="me" options={{ title: 'Профиль', tabBarIcon: icon(User) }} />
    </Tabs>
  );
}
