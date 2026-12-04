import { useQuery } from '@tanstack/react-query';
import { Tabs } from 'expo-router';
import { Heart, House, Play, Search, User } from 'lucide-react-native';
import React from 'react';

import { get } from '@/api/client';
import { TabBar } from '@/components/TabBar';
import { useSession } from '@/stores/session';

/** Таббар B2C: Главная · Поиск · Reels · Избранное · Профиль. */
export default function B2CTabs() {
  const access = useSession((s) => s.access);
  const favs = useQuery({
    queryKey: ['favorites', 'count'],
    queryFn: () => get('/me/favorites/', { page_size: 50 }, { b2c: true }).then((r) => r.results.length as number),
    enabled: !!access,
  });
  const icon = (I: any) => ({ color }: { color: any }) => <I color={color} size={24} strokeWidth={1.75} />;
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: 'Главная', tabBarIcon: icon(House) }} />
      <Tabs.Screen name="search" options={{ title: 'Поиск', tabBarIcon: icon(Search) }} />
      <Tabs.Screen name="reels" options={{ title: 'Reels', tabBarIcon: icon(Play) }} />
      <Tabs.Screen name="favorites" options={{ title: 'Избранное', tabBarIcon: icon(Heart), tabBarBadge: favs.data || undefined }} />
      <Tabs.Screen name="profile" options={{ title: 'Профиль', tabBarIcon: icon(User) }} />
    </Tabs>
  );
}
