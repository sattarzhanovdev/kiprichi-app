import { useMutation, useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';

import { api, get } from '@/api/client';
import { Button, Checkbox, ErrorState, Loader, Sheet, T, toast } from '@/components/ui';

type Team = { candidates: { id: string; name: string }[]; selected: string[] };

export function CoauthorSheet({ listingId, onClose }: { listingId: string; onClose: () => void }) {
  const url = `/listings/${listingId}/coauthors/`;
  const key = ['coauthors', listingId];
  const team = useQuery({ queryKey: key, queryFn: () => get<Team>(url) });
  const [draft, setDraft] = useState<string[]>();
  const selected = draft ?? team.data?.selected ?? [];
  const save = useMutation({
    mutationFn: () => api.put(url, { memberships: selected }),
    onSuccess: () => { void team.refetch(); toast('Соавторы сохранены'); onClose(); },
    onError: (error) => toast(error.message),
  });
  return (
    <Sheet visible onClose={onClose} title="Соавторы объявления">
      {team.isPending ? <Loader /> : team.error ? <ErrorState error={team.error} onRetry={team.refetch} /> :
        team.data?.candidates.length ? <>
          <T v="bodySm">Имена выбранных участников команды будут видны в объявлении.</T>
          {team.data.candidates.map((item) => (
            <Checkbox key={item.id} label={item.name} checked={selected.includes(item.id)} onChange={(active) =>
              setDraft(active ? [...selected, item.id] : selected.filter((id) => id !== item.id))} />
          ))}
          <Button title="Сохранить" loading={save.isPending} onPress={() => save.mutate()} />
        </> : <T v="bodySm">Добавлять соавторов можно из действующей команды организации.</T>}
    </Sheet>
  );
}
