import { useQuery } from '@tanstack/react-query';
import { Tabs } from 'expo-router';
import { FileText, LayoutGrid, ListChecks, SquareCheckBig, User } from 'lucide-react-native';
import React from 'react';

import { get } from '@/api/client';
import { TabBar } from '@/components/TabBar';

/** Таббар B2B: Дашборд · Объекты · Лиды · Задачи · Профиль. */
export default function B2BTabs() {
  const leads = useQuery({ queryKey: ['leads-new-count'], queryFn: () => get('/crm/leads/', { stage: 'NEW', page_size: 1 }).then((r) => r.counts?.NEW as number), refetchInterval: 60_000 });
  const icon = (I: any) => ({ color }: { color: any }) => <I color={color} size={24} strokeWidth={1.75} />;
  return (
    <Tabs tabBar={(p) => <TabBar {...p} dark={false} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: 'Дашборд', tabBarIcon: icon(LayoutGrid) }} />
      <Tabs.Screen name="objects" options={{ title: 'Объекты', tabBarIcon: icon(FileText) }} />
      <Tabs.Screen name="leads" options={{ title: 'Лиды', tabBarIcon: icon(ListChecks), tabBarBadge: leads.data || undefined }} />
      <Tabs.Screen name="tasks" options={{ title: 'Задачи', tabBarIcon: icon(SquareCheckBig) }} />
      <Tabs.Screen name="me" options={{ title: 'Профиль', tabBarIcon: icon(User) }} />
    </Tabs>
  );
}
