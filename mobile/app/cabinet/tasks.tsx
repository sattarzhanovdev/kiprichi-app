import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Check, Plus, SquareCheckBig } from 'lucide-react-native';
import React, { useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { del, get, patch } from '@/api/client';
import { TaskSheet } from '@/components/TaskSheet';
import { EmptyState, Loader, T, Tabs } from '@/components/ui';
import { date, time } from '@/lib/format';
import { colors, radius } from '@/theme/tokens';


/** R-24: задачи — сегодня, просрочено, предстоящие, выполненные + быстрое создание. */
export default function Tasks() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const qc = useQueryClient();
  const [f, setF] = useState('today');
  const [open, setOpen] = useState(false);
  const q = useInfiniteQuery({
    queryKey: ['tasks', f],
    queryFn: ({ pageParam }) => get('/crm/tasks/', { filter: f, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (l: any) => l.next || undefined,
  });
  const items = q.data?.pages.flatMap((p: any) => p.results) ?? [];
  const counts = q.data?.pages[0]?.counts || {};
  const toggle = async (t: any) => {
    await patch(`/crm/tasks/${t.id}/`, { done: !t.done });
    qc.invalidateQueries({ queryKey: ['tasks'] });
  };
  return (
    <View style={{ flex: 1, backgroundColor: colors.paper, paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, paddingBottom: 8 }}>
        <T v="title" style={{ flex: 1 }}>Задачи</T>
        <Pressable onPress={() => setOpen(true)} style={{ width: 44, height: 44, borderRadius: radius.button, backgroundColor: colors.ember, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Новая задача">
          <Plus color={colors.paper} size={24} />
        </Pressable>
      </View>
      <Tabs value={f} onChange={setF} items={[
        { key: 'today', label: 'Сегодня', count: counts.today },
        { key: 'overdue', label: 'Просрочено', count: counts.overdue },
        { key: 'upcoming', label: 'Предстоящие' },
        { key: 'done', label: 'Выполненные' },
      ]} />
      {q.isLoading ? <Loader /> : (
        <FlatList
          data={items}
          keyExtractor={(t: any) => t.id}
          contentContainerStyle={{ paddingHorizontal: 16 }}
          refreshing={q.isRefetching}
          onRefresh={q.refetch}
          renderItem={({ item: t }) => {
            const overdue = !t.done && t.due_at && new Date(t.due_at) < new Date();
            return (
              <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.fog }}>
                <Pressable onPress={() => toggle(t)} hitSlop={8} style={{ width: 28, height: 28, borderRadius: 8, borderWidth: 1.5, borderColor: t.done ? colors.ember : colors.mist, backgroundColor: t.done ? colors.ember : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                  {t.done ? <Check color={colors.paper} size={16} strokeWidth={3} /> : null}
                </Pressable>
                <Pressable style={{ flex: 1, marginLeft: 12 }} onPress={() => t.lead && router.push(`/b2b/lead/${t.lead}`)} onLongPress={async () => { await del(`/crm/tasks/${t.id}/`); q.refetch(); }}>
                  <T v="body" style={t.done ? { textDecorationLine: 'line-through', color: colors.steel } : undefined}>{t.title}</T>
                  <T v="caption" color={overdue ? colors.danger : colors.pewter}>{[t.due_at ? `${date(t.due_at)}, ${time(t.due_at)}` : null, t.lead_name || t.contact_name, t.property_title].filter(Boolean).join(' · ')}</T>
                </Pressable>
              </View>
            );
          }}
          ListEmptyComponent={<EmptyState icon={<SquareCheckBig color={colors.steel} size={48} strokeWidth={1.5} />} title={f === 'overdue' ? 'Просроченных нет' : 'Задач нет'} />}
        />
      )}
      <TaskSheet visible={open} onClose={() => setOpen(false)} onSaved={() => qc.invalidateQueries({ queryKey: ['tasks'] })} />
    </View>
  );
}

