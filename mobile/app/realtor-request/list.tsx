import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React from 'react';

import { get } from '@/api/client';
import { Button, EmptyState, Header, ListRow, Loader, Screen } from '@/components/ui';
import { date } from '@/lib/format';

const GOAL: Record<string, string> = { BUY: 'Купить', RENT: 'Снять', SELL: 'Продать', RENT_OUT: 'Сдать' };
const STATUS: Record<string, string> = { OPEN: 'Выбор специалиста', CHOSEN: 'Специалист выбран', CANCELLED: 'Отменён', CLOSED: 'Закрыт' };

export default function RequestsList() {
  const router = useRouter();
  const q = useQuery({ queryKey: ['rr-list'], queryFn: () => get('/realtor-requests/', undefined, { b2c: true }) });
  return (
    <Screen header={<Header title="Подбор риелтора" />} footer={<Button title="Новый запрос" onPress={() => router.push('/realtor-request')} />}>
      {q.isLoading ? <Loader /> : (q.data || []).length === 0 ? <EmptyState title="Запросов пока нет" text="Опишите задачу — подберём проверенного специалиста" /> :
        q.data.map((r: any) => (
          <ListRow key={r.id} title={`${GOAL[r.goal]} · ${r.chosen?.name || STATUS[r.status]}`} subtitle={`${date(r.created_at, true)} · ${STATUS[r.status]}`} onPress={() => router.push(`/realtor-request/${r.id}`)} />
        ))}
    </Screen>
  );
}
