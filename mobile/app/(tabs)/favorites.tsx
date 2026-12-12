import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Bell, Bookmark } from 'lucide-react-native';
import React, { useState } from 'react';
import { Dimensions, FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { del, get, patch } from '@/api/client';
import { ListingCard } from '@/components/ListingCard';
import { Avatar, Button, EmptyState, Loader, Segmented, T, Tag, toast } from '@/components/ui';
import { useSearch } from '@/stores/search';
import { useSession } from '@/stores/session';
import { colors, radius } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

const W = Dimensions.get('window').width;

/** C-31: избранное — объекты, сохранённые поиски (C-32), специалисты. */
export default function Favorites() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { access } = useSession();
  const [tab, setTab] = useState<'objects' | 'searches' | 'pros'>('objects');
  const objects = useQuery({ queryKey: ['favorites', 'list'], queryFn: () => get('/me/favorites/', { page_size: 50 }, { b2c: true }), enabled: !!access });
  const searches = useQuery({ queryKey: ['saved-searches'], queryFn: () => get('/me/saved-searches/', undefined, { b2c: true }), enabled: !!access && tab === 'searches' });
  const pros = useQuery({ queryKey: ['favorites', 'pros'], queryFn: () => get('/me/favorites/', { kind: 'pros' }, { b2c: true }), enabled: !!access && tab === 'pros' });
  const search = useSearch();

  if (!access) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.canvas, paddingTop: insets.top + 40 }}>
        <EmptyState icon={<Bookmark color={colors.steel} size={48} strokeWidth={1.5} />} title="Сохраняйте понравившееся" text="Войдите, чтобы избранное синхронизировалось на всех устройствах" action="Войти" onAction={() => router.push('/auth/phone')} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas, paddingTop: insets.top }}>
      <View style={{ padding: 16, paddingBottom: 8 }}>
        <T v="title">Избранное</T>
        <View style={{ marginTop: 16 }}>
          <Segmented value={tab} onChange={setTab} options={[{ value: 'objects', label: 'Объекты' }, { value: 'searches', label: 'Поиски' }, { value: 'pros', label: 'Специалисты' }]} />
        </View>
      </View>
      {tab === 'objects' ? (
        objects.isLoading ? <Loader /> : (
          <FlatList
            data={objects.data?.results || []}
            keyExtractor={(i: any) => i.id}
            contentContainerStyle={{ padding: 16, gap: 28 }}
            refreshing={objects.isRefetching}
            onRefresh={objects.refetch}
            renderItem={({ item }) => <ListingCard item={item} width={W - 32} />}
            ListEmptyComponent={<EmptyState icon={<Bookmark color={colors.steel} size={48} strokeWidth={1.5} />} title="Пока пусто" text="Нажмите «Сохранить» в Reels или на значок закладки в карточке объекта" action="Перейти к поиску" onAction={() => router.push('/search')} />}
          />
        )
      ) : tab === 'searches' ? (
        <FlatList
          data={searches.data || []}
          keyExtractor={(i: any) => i.id}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          refreshing={searches.isRefetching}
          onRefresh={searches.refetch}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => { search.replace(item.params); patch(`/me/saved-searches/${item.id}/`, { seen: true }, { b2c: true }); router.push('/search'); }}
              style={{ borderWidth: 1, borderColor: colors.mist, borderRadius: radius.card, padding: 16 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <T v="subheading" weight={600} style={{ flex: 1 }} numberOfLines={2}>{item.name}</T>
                {item.new_count ? <Tag label={`+${item.new_count} новых`} tone="ember" /> : null}
              </View>
              <T v="bodySm" style={{ marginTop: 4 }}>{item.total} объектов · уведомления: {{ INSTANT: 'сразу', DAILY: 'раз в день', OFF: 'выкл.' }[item.notify as string]}</T>
              <View style={{ flexDirection: 'row', gap: 16, marginTop: 8 }}>
                <Button title={item.notify === 'OFF' ? 'Включить уведомления' : 'Выключить уведомления'} variant="ghost" icon={<Bell size={16} color={colors.ember} />}
                  onPress={async () => { await patch(`/me/saved-searches/${item.id}/`, { notify: item.notify === 'OFF' ? 'DAILY' : 'OFF' }, { b2c: true }); searches.refetch(); }} />
                <Button title="Удалить" variant="ghost" onPress={async () => { await del(`/me/saved-searches/${item.id}/`, undefined, { b2c: true }); toast('Поиск удалён'); searches.refetch(); }} />
              </View>
            </Pressable>
          )}
          ListEmptyComponent={<EmptyState title="Нет сохранённых поисков" text="Сохраните поиск, и мы сообщим о новых объектах" action="К поиску" secondary onAction={() => router.push('/search')} />}
        />
      ) : (
        <FlatList
          data={pros.data?.results || []}
          keyExtractor={(i: any) => i.id}
          contentContainerStyle={{ padding: 16 }}
          renderItem={({ item }) => (
            <Pressable onPress={() => router.push(`/pro/${item.id}`)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12 }}>
              <Avatar name={item.name} initials={item.initials} uri={item.photo} />
              <View style={{ marginLeft: 12 }}><T v="subheading">{item.name}</T><T v="bodySm">{item.type_label}</T></View>
            </Pressable>
          )}
          ListEmptyComponent={<EmptyState title="Нет сохранённых специалистов" text="Сохраняйте риелторов из их профиля" />}
        />
      )}
    </View>
  );
}
