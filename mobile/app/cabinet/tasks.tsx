import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Alert, FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { del, get, patch } from '@/api/client';
import { ArtEmpty, Chip, Fab, Panel, PillTabs, RoundCheck, TabHeader } from '@/components/MockKit';
import { mock } from '@/components/Mockup';
import { SwipeActions } from '@/components/SwipeActions';
import { TaskSheet } from '@/components/TaskSheet';
import { Loader, T, toast } from '@/components/ui';
import { date, time } from '@/lib/format';
import { colors } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

/** R-24: задачи — сегодня, просрочено, предстоящие, выполненные + быстрое создание. */
export default function Tasks() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const qc = useQueryClient();
  const [f, setF] = useState('today');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const confirmDelete = (t: any) => Alert.alert('Удалить задачу?', t.title, [
    { text: 'Отмена', style: 'cancel' },
    {
      text: 'Удалить', style: 'destructive', onPress: async () => {
        try {
          await del(`/crm/tasks/${t.id}/`);
          q.refetch();
        } catch (e: any) {
          toast(e?.message || 'Не удалось удалить задачу');
        }
      },
    },
  ]);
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
    <View style={{ flex: 1, backgroundColor: mock.paper, paddingTop: insets.top }}>
      <TabHeader caption={counts.today ? `Сегодня выполнено ${counts.today_done ?? 0} из ${counts.today}` : 'Планер'} title="Задачи" />
      <PillTabs value={f} onChange={setF} items={[
        { key: 'today', label: 'Сегодня', count: counts.today },
        { key: 'overdue', label: 'Просрочено', count: counts.overdue },
        { key: 'upcoming', label: 'Предстоящие' },
        { key: 'done', label: 'Выполненные' },
      ]} />
      {q.isLoading ? <Loader /> : (
        <FlatList
          data={items}
          keyExtractor={(t: any) => t.id}
          contentContainerStyle={{ padding: 20, paddingBottom: 110, gap: 8 }}
          refreshing={q.isRefetching}
          onRefresh={q.refetch}
          renderItem={({ item: t }) => {
            const overdue = !t.done && t.due_at && new Date(t.due_at) < new Date();
            const who = t.lead_name || t.contact_name;
            return (
              <SwipeActions onEdit={() => setEditing(t)} onDelete={() => confirmDelete(t)}>
              <Panel style={{ flexDirection: 'row', alignItems: 'center', padding: 14 }}>
                <RoundCheck checked={t.done} onPress={() => toggle(t)} />
                <Pressable style={{ flex: 1, marginLeft: 12 }} onPress={() => t.lead && router.push(`/b2b/lead/${t.lead}`)}
                  onLongPress={() => confirmDelete(t)}>
                  <T v="body" weight={500} color={t.done ? mock.muted : colors.ink} style={t.done ? { textDecorationLine: 'line-through' } : undefined}>{t.title}</T>
                  <View style={{ flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                    {t.due_at ? <Chip label={`${date(t.due_at)}, ${time(t.due_at)}`} t={overdue ? 'red' : t.done ? 'muted' : 'accent'} /> : null}
                    {who ? <Chip label={who} t="blue" /> : null}
                    {t.property_title ? <Chip label={t.property_title} /> : null}
                  </View>
                </Pressable>
              </Panel>
              </SwipeActions>
            );
          }}
          ListEmptyComponent={<ArtEmpty art="cottage" title={f === 'overdue' ? 'Просроченных нет' : 'Задач нет'}
            text={f === 'overdue' ? 'Всё вовремя — так держать' : 'Запланируйте показ, звонок или встречу'}
            action={f === 'done' ? undefined : 'Новая задача'} onAction={() => setOpen(true)} />}
        />
      )}
      <Fab label="Новая задача" onPress={() => setOpen(true)} />
      <TaskSheet visible={open} onClose={() => setOpen(false)} onSaved={() => qc.invalidateQueries({ queryKey: ['tasks'] })} />
      <TaskSheet visible={!!editing} task={editing} onClose={() => setEditing(null)} onSaved={() => qc.invalidateQueries({ queryKey: ['tasks'] })} />
    </View>
  );
}
