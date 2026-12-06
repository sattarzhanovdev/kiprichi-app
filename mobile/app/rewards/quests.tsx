import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

import { get } from '@/api/client';
import { ArtEmpty, Chip, Panel, Tone } from '@/components/MockKit';
import { Header, Loader, ProgressSteps, Screen, T, Tag } from '@/components/ui';
import { QUEST_STATUS } from '@/lib/format';
import { colors, radius } from '@/theme/tokens';

const TONE: Record<string, Tone> = { neutral: 'muted', warning: 'accent', success: 'green', danger: 'red' };

/** BON-02: каталог заданий. */
export default function Quests() {
  const router = useRouter();
  const q = useQuery({ queryKey: ['quests'], queryFn: () => get('/rewards/quests/', undefined, { b2c: true }) });
  return (
    <Screen header={<Header title="Задания" subtitle="Выполняйте и получайте кирпичи" />} contentStyle={{ paddingHorizontal: 20 }} refreshing={q.isRefetching} onRefresh={q.refetch}>
      {q.isLoading ? <Loader /> : !(q.data || []).length ? <ArtEmpty art="plans" title="Заданий пока нет" text="Загляните позже — мы регулярно добавляем новые" /> : q.data.map((x: any) => (
        <Panel key={x.id} onPress={() => router.push(`/rewards/quest/${x.id}`)} style={{ padding: 16, marginBottom: 10, opacity: x.status === 'DONE' ? 0.6 : 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <T v="subheading" weight={600}>{x.title}</T>
              <T v="bodySm" color={colors.muted}>{x.description}</T>
            </View>
            <Chip label={`+${x.reward}`} t="accent" />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 12 }}>
            <View style={{ flex: 1 }}><ProgressSteps step={Math.min(x.progress, x.target)} total={x.target} /></View>
            <Chip label={QUEST_STATUS[x.status]?.label || x.status} t={TONE[QUEST_STATUS[x.status]?.tone] || 'muted'} />
          </View>
        </Panel>
      ))}
    </Screen>
  );
}
