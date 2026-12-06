import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { del, get, post } from '@/api/client';
import { toast } from '@/components/ui';
import { useSession } from '@/stores/session';

import { track } from './analytics';

export function useMe() {
  const access = useSession((s) => s.access);
  const setAccount = useSession((s) => s.setAccount);
  const q = useQuery({ queryKey: ['me'], queryFn: () => get('/me/', undefined, { b2c: true }), enabled: !!access });
  useEffect(() => {
    if (q.data) setAccount(q.data);
  }, [q.data, setAccount]);
  return q;
}

export function useAppConfig() {
  return useQuery({ queryKey: ['app-config'], queryFn: () => get('/app/config/'), staleTime: 5 * 60_000 });
}

/** Избранное с оптимистичным обновлением и гостевым барьером (AUTH-10). */
export function useFavorite(listingId: string, initial: boolean) {
  const [active, setActive] = useState(initial);
  const qc = useQueryClient();
  const requireAuth = useSession((s) => s.requireAuth);
  useEffect(() => setActive(initial), [initial]);
  const m = useMutation({
    mutationFn: (next: boolean) =>
      next ? post('/me/favorites/', { listing_id: listingId }, { b2c: true }) : del('/me/favorites/', { listing_id: listingId }, { b2c: true }),
    onError: (_e, next) => {
      setActive(!next);
      toast('Не удалось обновить избранное');
    },
    onSuccess: (_d, next) => {
      qc.invalidateQueries({ queryKey: ['favorites'] });
      qc.invalidateQueries({ queryKey: ['reels'] });
      if (next) track('favorite_add', listingId);
    },
  });
  const toggle = () =>
    requireAuth(() => {
      const next = !active;
      setActive(next);
      m.mutate(next);
    }, 'Войдите, чтобы сохранять объекты в избранное');
  return { active, toggle };
}

export function useCities() {
  return useQuery({ queryKey: ['cities'], queryFn: () => get('/geo/cities/'), staleTime: 3600_000 });
}

export function useDistricts(city?: string | null) {
  return useQuery({ queryKey: ['districts', city], queryFn: () => get('/geo/districts/', { city }), enabled: !!city, staleTime: 3600_000 });
}

export function useCategories() {
  return useQuery({ queryKey: ['categories'], queryFn: () => get('/dictionaries/categories/'), staleTime: 3600_000 });
}

export function useDict(kind: string) {
  return useQuery({ queryKey: ['dict', kind], queryFn: () => get(`/dictionaries/${kind}/`), staleTime: 3600_000 });
}

export function useCategoryForm(code?: string | null) {
  return useQuery({ queryKey: ['form', code], queryFn: () => get(`/dictionaries/categories/${code}/form/`), enabled: !!code, staleTime: 3600_000 });
}

export function useUnread() {
  const access = useSession((s) => s.access);
  const cabinet = useSession((s) => s.cabinet.kind);
  return useQuery({
    queryKey: ['notifications', 'unread', cabinet],
    queryFn: () => get('/me/notifications/', { page_size: 1, cabinet }, { b2c: true }).then((r) => r.unread as number),
    enabled: !!access,
    refetchInterval: 60_000,
  });
}
