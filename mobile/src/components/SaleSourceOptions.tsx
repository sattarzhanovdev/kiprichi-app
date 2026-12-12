import { useMutation, useQuery } from '@tanstack/react-query';
import React from 'react';
import { ScrollView, View } from 'react-native';

import { Conversation } from '@/api/chat';
import { get } from '@/api/client';
import { Button, Loader, Sheet, T, toast } from '@/components/ui';

export type SaleSource = { lead_id: string } | { conversation_id: string } | { source: 'Вне платформы' | 'Неизвестно' };

type Props = {
  listingId: string;
  onClose: () => void;
  onSave: (source: SaleSource) => Promise<void>;
  leads?: { id: string; name: string; source: string }[];
  loadingLeads?: boolean;
  retryLeads?: () => void;
};

export function SaleSourceOptions({ listingId, onClose, onSave, leads = [], loadingLeads, retryLeads }: Props) {
  const chats = useQuery({
    queryKey: ['sale-source-conversations', listingId],
    queryFn: () => get<Conversation[]>('/chat/', { listing: listingId }),
  });
  const save = useMutation({ mutationFn: onSave, onError: (error) => toast(error.message) });
  return (
    <Sheet visible title="Источник сделки" onClose={() => { if (!save.isPending) onClose(); }}>
      <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ gap: 8 }}>
        {chats.isLoading || loadingLeads ? <Loader inline /> : null}
        {retryLeads ? <Button title="Повторить загрузку лидов" variant="secondary" onPress={retryLeads} /> : null}
        {chats.error ? <Button title="Повторить загрузку переписок" variant="secondary" onPress={() => { void chats.refetch(); }} /> : null}
        {leads.length ? <T v="bodySm">Выигранные лиды</T> : null}
        {leads.map((lead) => <Button key={lead.id} title={`${lead.name} · ${lead.source}`} variant="secondary"
          disabled={save.isPending} onPress={() => save.mutate({ lead_id: lead.id })} />)}
        {chats.data?.length ? <T v="bodySm">Переписки по объявлению</T> : null}
        {chats.data?.map((chat) => <Button key={chat.id} title={chat.peer.name} variant="secondary"
          disabled={save.isPending} onPress={() => save.mutate({ conversation_id: chat.id })} />)}
      </ScrollView>
      <View style={{ gap: 8, marginTop: 8 }}>
        <Button title="Вне платформы" variant="secondary" disabled={save.isPending} onPress={() => save.mutate({ source: 'Вне платформы' })} />
        <Button title="Источник неизвестен" variant="secondary" disabled={save.isPending} onPress={() => save.mutate({ source: 'Неизвестно' })} />
      </View>
    </Sheet>
  );
}
