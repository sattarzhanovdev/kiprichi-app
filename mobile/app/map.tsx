import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ChevronLeft, List, SlidersHorizontal } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Dimensions, Pressable, View } from 'react-native';
import MapView, { Marker, Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { get } from '@/api/client';
import { ListingCard } from '@/components/ListingCard';
import { IconButton, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { compactMoney } from '@/lib/format';
import { useCities } from '@/lib/hooks';
import { toQuery, useSearch } from '@/stores/search';
import { useSession } from '@/stores/session';
import { colors, radius } from '@/theme/tokens';

const W = Dimensions.get('window').width;


/** C-04: поиск на карте (точки по bbox, мини-карточка). Кластеризация — на стороне карты при большом числе точек. */
export default function MapScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { filters } = useSearch();
  const { cityId } = useSession();
  const cities = useCities();
  const city = (cities.data || []).find((c: any) => c.id === cityId) || cities.data?.[0];
  const [bbox, setBbox] = useState<string | undefined>();
  const [selected, setSelected] = useState<string | null>(null);
  const q = useMemo(() => ({ ...toQuery(filters, cityId), bbox }), [filters, cityId, bbox]);
  const points = useQuery({ queryKey: ['map', q], queryFn: () => get('/catalog/listings/map/', q) });
  const card = useQuery({ queryKey: ['listing-card', selected], queryFn: () => get(`/catalog/listings/${selected}/`), enabled: !!selected });

  const onRegion = (r: Region) => {
    setBbox([r.longitude - r.longitudeDelta / 2, r.latitude - r.latitudeDelta / 2, r.longitude + r.longitudeDelta / 2, r.latitude + r.latitudeDelta / 2].map((x) => x.toFixed(5)).join(','));
  };

  React.useEffect(() => track('map_open'), []);

  return (
    <View style={{ flex: 1, backgroundColor: colors.fog }}>
      {city ? (
        <MapView
          style={{ flex: 1 }}
          initialRegion={{ latitude: city.lat, longitude: city.lng, latitudeDelta: 0.12, longitudeDelta: 0.12 }}
          onRegionChangeComplete={onRegion}
          onPress={() => setSelected(null)}
        >
          {(points.data || []).map((p: any) => (
            <Marker key={p.id} coordinate={{ latitude: p.lat, longitude: p.lng }} onPress={(e) => { e.stopPropagation(); setSelected(p.id); }} tracksViewChanges={false}>
              <View style={{ backgroundColor: selected === p.id ? colors.ember : colors.paper, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: selected === p.id ? colors.ember : colors.mist }}>
                <T v="caption" weight={600} color={selected === p.id ? colors.paper : colors.ink}>{compactMoney(p.price, p.currency)}</T>
              </View>
            </Marker>
          ))}
        </MapView>
      ) : null}
      <View style={{ position: 'absolute', top: insets.top + 8, left: 16, right: 16, flexDirection: 'row', gap: 8 }}>
        <IconButton label="Назад" glass onPress={() => router.back()}><ChevronLeft color={colors.ink} size={24} /></IconButton>
        <View style={{ flex: 1 }} />
        <IconButton label="Фильтры" glass onPress={() => router.push('/filters')}><SlidersHorizontal color={colors.ink} size={20} /></IconButton>
        <IconButton label="Списком" glass onPress={() => router.replace('/search')}><List color={colors.ink} size={20} /></IconButton>
      </View>
      <View style={{ position: 'absolute', top: insets.top + 64, alignSelf: 'center', backgroundColor: colors.carbon, borderRadius: radius.card, paddingHorizontal: 12, paddingVertical: 6 }}>
        <T v="caption" color={colors.paper}>{points.isFetching ? 'Загружаем…' : `${points.data?.length || 0} объектов в области`}</T>
      </View>
      {selected && card.data ? (
        <Pressable onPress={() => router.push(`/listing/${selected}`)} style={{ position: 'absolute', bottom: insets.bottom + 16, left: 16, right: 16, backgroundColor: colors.paper, borderRadius: radius.sheet, padding: 12 }}>
          <ListingCard item={{ ...card.data, photos: card.data.media.filter((m: any) => m.kind === 'photo').map((m: any) => m.url) }} width={W - 56} />
        </Pressable>
      ) : null}
    </View>
  );
}
