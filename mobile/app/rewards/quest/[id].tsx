import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { get, post } from '@/api/client';
import { Button, Header, Input, Loader, ProgressSteps, Screen, T, Tag, toast } from '@/components/ui';
import { QUEST_STATUS } from '@/lib/format';
import { colors } from '@/theme/tokens';


const ACTION: Record<string, [string, string]> = {
  favorite_added: ['Найти квартиру', '/search'],
  saved_search_created: ['Перейти к поиску', '/search'],
  contact_author: ['Найти объект', '/search'],
  listing_published: ['Разместить объявление', '/sell'],
  profile_completed: ['Заполнить профиль', '/settings/profile'],
  referral_qualified: ['Пригласить друга', '/rewards/referral'],
};

/** BON-03: детали задания. Автозадания засчитываются сервером, ручные — отправляются на проверку. */
export default function QuestDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['quest', id], queryFn: () => get(`/rewards/quests/${id}/`, undefined, { b2c: true }) });
  const [proof, setProof] = useState('');
  const [loading, setLoading] = useState(false);
  if (q.isLoading) return <Loader />;
  const x = q.data;
  const manual = x.verification === 'MANUAL';
  const claim = async () => {
    setLoading(true);
    try {
      await post(`/rewards/quests/${id}/claim/`, { proof }, { b2c: true });
      toast(manual ? 'Отправлено на проверку' : `+${x.reward} кирпичей`);
      qc.invalidateQueries();
    } catch (e: any) { toast(e.message); } finally { setLoading(false); }
  };
  const action = ACTION[x.trigger_event];
  const done = ['DONE', 'ON_REVIEW'].includes(x.status);
  return (
    <Screen header={<Header title="Задание" />} footer={done ? undefined : manual ? <Button title="Отправить на проверку" onPress={claim} loading={loading} disabled={!proof.trim()} /> : action ? <Button title={action[0]} onPress={() => router.push(action[1] as any)} /> : undefined}>
      <Tag label={QUEST_STATUS[x.status]?.label} tone={QUEST_STATUS[x.status]?.tone} />
      <T v="title" style={{ marginTop: 12 }}>{x.title}</T>
      <T v="body" color={colors.graphite} style={{ marginTop: 8 }}>{x.description}</T>
      <T v="display" color={colors.ember} style={{ marginTop: 24 }}>+{x.reward}</T>
      <T v="caption">кирпичей</T>
      <View style={{ marginTop: 24 }}>
        <T v="bodySm" style={{ marginBottom: 8 }}>Прогресс: {x.progress} из {x.target}</T>
        <ProgressSteps step={Math.min(x.progress, x.target)} total={x.target} />
      </View>
      {manual && !done ? <View style={{ marginTop: 24 }}><Input label="Подтверждение" value={proof} onChangeText={setProof} placeholder="Ссылка или описание" multiline /></View> : null}
      <T v="caption" style={{ marginTop: 24 }}>{manual ? 'Модератор проверит подтверждение и начислит кирпичи.' : 'Кирпичи начисляются автоматически, когда условие выполнено.'}</T>
    </Screen>
  );
}
