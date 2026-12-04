import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, View } from 'react-native';

import { get } from '@/api/client';
import { EmptyState, Header, Loader, ProgressSteps, Screen, T, Tag } from '@/components/ui';
import { QUEST_STATUS } from '@/lib/format';
import { colors, radius } from '@/theme/tokens';

/** BON-02: каталог заданий. */
export default function Quests() {
  const router = useRouter();
  const q = useQuery({ queryKey: ['quests'], queryFn: () => get('/rewards/quests/', undefined, { b2c: true }) });
  return (
    <Screen header={<Header title="Задания" />} refreshing={q.isRefetching} onRefresh={q.refetch}>
      {q.isLoading ? <Loader /> : !(q.data || []).length ? <EmptyState title="Заданий пока нет" /> : q.data.map((x: any) => (
        <Pressable key={x.id} onPress={() => router.push(`/rewards/quest/${x.id}`)} style={{ borderWidth: 1, borderColor: colors.mist, borderRadius: radius.card, padding: 16, marginBottom: 12, opacity: x.status === 'DONE' ? 0.6 : 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <T v="subheading" weight={600}>{x.title}</T>
              <T v="bodySm">{x.description}</T>
            </View>
            <T v="heading" color={colors.ember}>+{x.reward}</T>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 12 }}>
            <View style={{ flex: 1 }}><ProgressSteps step={Math.min(x.progress, x.target)} total={x.target} /></View>
            <Tag label={QUEST_STATUS[x.status]?.label || x.status} tone={QUEST_STATUS[x.status]?.tone} />
          </View>
        </Pressable>
      ))}
    </Screen>
  );
}
