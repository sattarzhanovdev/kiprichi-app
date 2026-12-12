import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowUpRight, ChevronLeft, House, List, LocateFixed, MapPin, Minus, Plus, SlidersHorizontal, X } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { Region } from 'react-native-maps';
import { Circle, MapHandle, PropertyMap as MapView, PropertyMarker as Marker } from '@/components/PropertyMap';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { get } from '@/api/client';
import { mock } from '@/components/Mockup';
import { ErrorState, IconButton, Loader, Sheet, T, tabular } from '@/components/ui';
import { track } from '@/lib/analytics';
import { compactMoney, money, params } from '@/lib/format';
import { useCities } from '@/lib/hooks';
import { toQuery, useSearch } from '@/stores/search';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

type MapPoint = { id: string; title: string; lat: number; lng: number; price: string | number; currency: string };
type MapListing = Omit<MapPoint, 'lat' | 'lng'> & {
  lat: number | null; lng: number | null; city_name?: string; district_name?: string; address?: string;
  rooms?: number; area?: string; floor?: number; floors_total?: number; location_approximate?: boolean;
  media?: { kind: string; url: string }[];
};
const markerAnchor = { x: 0.5, y: 0.5 };

function groupPoints(points: MapPoint[], region: Region, width: number, height: number, emphasized: string | null) {
  const latitudeCell = Math.max(0.000001, region.latitudeDelta * 52 / Math.max(1, height));
  const longitudeCell = Math.max(0.000001, region.longitudeDelta * 72 / Math.max(1, width));
  const cells = new Map<string, MapPoint[]>();
  for (const point of points) {
    const key = point.id === emphasized ? point.id : `${Math.floor(point.lat / latitudeCell)}:${Math.floor(point.lng / longitudeCell)}`;
    const members = cells.get(key);
    if (members) members.push(point);
    else cells.set(key, [point]);
  }
  return [...cells.entries()].map(([key, members]) => ({
    key,
    members,
    latitude: members.reduce((sum, point) => sum + point.lat, 0) / members.length,
    longitude: members.reduce((sum, point) => sum + point.lng, 0) / members.length,
  }));
}

function MapPreview({ item, onOpen, onClose }: { item: MapListing; onOpen?: () => void; onClose?: () => void }) {
  const photo = item.media?.find((media) => media.kind === 'photo')?.url;
  const address = [item.district_name, item.address].filter(Boolean).join(', ');
  const details = params(item);
  return (
    <View style={styles.preview}>
      <Pressable accessibilityRole={onOpen ? 'button' : undefined} onPress={onOpen} disabled={!onOpen} style={styles.previewBody}>
        <View style={styles.previewPhoto}>
          {photo ? <Image source={photo} contentFit="cover" style={StyleSheet.absoluteFill} /> : <House size={26} color={mock.muted} />}
        </View>
        <View style={styles.previewContent}>
          <T v="subheading" weight={600} style={tabular}>{money(item.price, item.currency)}</T>
          <T v="bodySm" weight={600} color={colors.ink} numberOfLines={1}>{item.title}</T>
          {details ? <T v="caption" numberOfLines={1}>{details}</T> : null}
          {address ? <View style={styles.previewAddress}>
            <MapPin size={12} color={mock.accent} />
            <T v="caption" numberOfLines={1} style={{ flex: 1 }}>{address}</T>
          </View> : null}
          {item.location_approximate ? <T v="caption">Примерное расположение</T> : null}
        </View>
        {onOpen ? <View style={styles.previewArrow}><ArrowUpRight size={19} color={colors.ink} /></View> : null}
      </Pressable>
      {onClose ? <Pressable accessibilityRole="button" accessibilityLabel="Закрыть карточку" onPress={onClose}
        style={styles.close} hitSlop={8}><X size={15} color={mock.muted} /></Pressable> : null}
    </View>
  );
}

export default function MapScreen() {
  const { listing } = useLocalSearchParams<{ listing?: string }>();
  const cityId = useSession((state) => state.cityId);
  return <CityMap key={listing ? `listing:${listing}` : `city:${cityId ?? ''}`} listing={listing} cityId={cityId} />;
}

function CityMap({ listing, cityId }: { listing?: string; cityId: string | null }) {
  const router = useRouter();
  const map = useRef<MapHandle>(null);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const filters = useSearch((state) => state.filters);
  const cities = useCities();
  const city = cityId ? cities.data?.find((entry: any) => entry.id === cityId) : cities.data?.[0];
  const [region, setRegion] = useState<Region | null>(null);
  const [selected, setSelected] = useState<MapPoint | null>(null);
  const [cluster, setCluster] = useState<MapPoint[]>([]);

  const listingId = listing ?? selected?.id;
  const location = useQuery({
    queryKey: ['listing', listingId],
    queryFn: ({ signal }) => get<MapListing>(`/catalog/listings/${listingId}/`, undefined, { signal }),
    enabled: !!listingId,
  });
  const item = location.data;
  const point = item?.lat != null && item?.lng != null ? { latitude: item.lat, longitude: item.lng } : null;
  const startRegion: Region | null = listing
    ? point && { ...point, latitudeDelta: item?.location_approximate ? 0.008 : 0.003, longitudeDelta: item?.location_approximate ? 0.008 : 0.003 }
    : city ? { latitude: city.lat, longitude: city.lng, latitudeDelta: 0.12, longitudeDelta: 0.12 } : null;
  const visibleRegion = region ?? startRegion;
  const bbox = visibleRegion && [
    visibleRegion.longitude - visibleRegion.longitudeDelta / 2,
    visibleRegion.latitude - visibleRegion.latitudeDelta / 2,
    visibleRegion.longitude + visibleRegion.longitudeDelta / 2,
    visibleRegion.latitude + visibleRegion.latitudeDelta / 2,
  ].map((coordinate) => coordinate.toFixed(5)).join(',');
  const filtersInArea = { ...toQuery(filters, city?.id), bbox };
  const points = useQuery({
    queryKey: ['map', filtersInArea],
    queryFn: ({ signal }) => get<MapPoint[]>('/catalog/listings/map/', filtersInArea, { signal }),
    enabled: !listing && !!startRegion,
    placeholderData: keepPreviousData,
  });
  const groups = useMemo(() => visibleRegion
    ? groupPoints(points.data ?? [], visibleRegion, width, height, selected?.id ?? null) : [],
  [height, points.data, selected?.id, visibleRegion, width]);
  const preview = item && item.price != null ? item : selected ? { ...selected } : null;

  const zoom = (factor: number) => {
    if (!visibleRegion) return;
    map.current?.animateToRegion({
      ...visibleRegion,
      latitudeDelta: Math.min(20, Math.max(0.0007, visibleRegion.latitudeDelta * factor)),
      longitudeDelta: Math.min(20, Math.max(0.0007, visibleRegion.longitudeDelta * factor)),
    }, 220);
  };

  useEffect(() => track('map_open'), []);

  return (
    <View style={styles.screen}>
      {startRegion ? (
        <MapView key={listing ?? city?.id} ref={map} style={{ flex: 1 }}
          showsBuildings showsCompass initialRegion={startRegion} onRegionChangeComplete={setRegion}
          onPress={() => setSelected(null)}>
          {listing && point && item?.location_approximate ? <Circle center={point} radius={110} strokeColor={mock.accent}
            fillColor={colors.emberTint + 'AA'} strokeWidth={2} /> : listing && point && item ? (
            <Marker mapLabel={compactMoney(item.price, item.currency)} mapActive coordinate={point} anchor={markerAnchor} tracksViewChanges={false}>
              <PriceMarker label={compactMoney(item.price, item.currency)} active />
            </Marker>
          ) : null}
          {!listing ? groups.map(({ key, members, latitude, longitude }) => {
            const single = members.length === 1;
            const active = single && selected?.id === members[0].id;
            return <Marker mapLabel={single ? compactMoney(members[0].price, members[0].currency) : String(members.length)} mapActive={active} mapGrouped={!single} key={`${key}:${active}:${members.length}`} coordinate={{ latitude, longitude }}
              anchor={markerAnchor} tracksViewChanges={false} zIndex={active ? 2 : 1}
              onPress={(event) => {
                event.stopPropagation();
                if (single) { setSelected(members[0]); return; }
                setSelected(null);
                const overlap = members.every((entry) => Math.abs(entry.lat - latitude) < 0.00004 && Math.abs(entry.lng - longitude) < 0.00004);
                if (overlap || !visibleRegion || visibleRegion.latitudeDelta <= 0.0012) {
                  setCluster(members);
                  return;
                }
                map.current?.animateToRegion({
                  latitude, longitude, latitudeDelta: visibleRegion.latitudeDelta * 0.48,
                  longitudeDelta: visibleRegion.longitudeDelta * 0.48,
                }, 260);
              }}>
              <PriceMarker label={single ? compactMoney(members[0].price, members[0].currency) : String(members.length)}
                active={active} grouped={!single} />
            </Marker>;
          }) : null}
        </MapView>
      ) : listing && location.error ? <ErrorState error={location.error} onRetry={location.refetch} /> :
        listing && !location.isLoading ? <View style={styles.noPoint}><T>У объявления нет точки на карте</T></View> : <Loader />}
      <View style={[styles.toolbar, { top: insets.top + 8 }]}>
        <IconButton label="Назад" glass onPress={() => router.back()}><ChevronLeft color={colors.ink} size={24} /></IconButton>
        <View style={{ flex: 1 }} />
        {!listing ? <>
          <IconButton label="Фильтры" glass onPress={() => router.push('/filters')}><SlidersHorizontal color={colors.ink} size={20} /></IconButton>
          <IconButton label="Списком" glass onPress={() => router.replace('/search')}><List color={colors.ink} size={20} /></IconButton>
        </> : null}
      </View>
      {!listing && startRegion ? <View style={[styles.summary, { top: insets.top + 65 }]}>
        <MapPin size={14} color={mock.accent} />
        <T v="caption" weight={600} color={colors.ink}>
          {points.error ? 'Объекты недоступны' : points.isFetching && !points.data ? 'Загружаем…' : `Объекты на карте · ${points.data?.length ?? 0}`}
        </T>
      </View> : null}
      {startRegion ? <View style={[styles.zoom, { top: insets.top + 120 }]}>
        <IconButton label="Приблизить" glass onPress={() => zoom(0.5)}><Plus size={21} color={colors.ink} /></IconButton>
        <IconButton label="Отдалить" glass onPress={() => zoom(2)}><Minus size={21} color={colors.ink} /></IconButton>
        <IconButton label={listing ? 'Показать расположение объекта' : 'Вернуться к центру города'} glass
          onPress={() => map.current?.animateToRegion(startRegion, 250)}><LocateFixed size={20} color={colors.ink} /></IconButton>
      </View> : null}
      {preview && (listing ? point : selected) ? <View style={[styles.previewPosition, { bottom: insets.bottom + 14 }]}>
        <MapPreview item={preview} onClose={listing ? undefined : () => setSelected(null)}
          onOpen={listing ? undefined : () => router.push({ pathname: '/listing/[id]', params: { id: preview.id } })} />
      </View> : null}
      <Sheet visible={cluster.length > 0} title="Объекты в этой точке" onClose={() => setCluster([])}>
        <ScrollView style={{ maxHeight: 320 }} keyboardShouldPersistTaps="handled">
          {cluster.map((entry) => <Pressable key={entry.id} accessibilityRole="button" style={styles.clusterRow}
            onPress={() => { setCluster([]); setSelected(entry); }}>
            <View style={{ flex: 1 }}>
              <T v="bodySm" weight={600} color={colors.ink} numberOfLines={1}>{entry.title || 'Объект'}</T>
              <T v="caption" style={tabular}>{money(entry.price, entry.currency)}</T>
            </View>
            <ArrowUpRight size={17} color={mock.accent} />
          </Pressable>)}
        </ScrollView>
      </Sheet>
    </View>
  );
}

function PriceMarker({ label, active, grouped }: { label: string; active?: boolean; grouped?: boolean }) {
  return (
    <View style={styles.marker} pointerEvents="none">
      <View style={[styles.markerBody, grouped && styles.markerGroup, active && styles.markerActive]}>
        {!grouped ? <View style={[styles.markerDot, active && styles.markerDotActive]} /> : null}
        <T v="caption" color={active ? colors.paper : colors.ink} weight={600} style={styles.markerText}>{label}</T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: mock.paper },
  noPoint: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  toolbar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', gap: 8 },
  summary: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.paper, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, borderColor: mock.line, paddingHorizontal: 12, paddingVertical: 6 },
  zoom: { position: 'absolute', right: 16, gap: 7 },
  marker: { padding: 4 },
  markerBody: { height: 27, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4,
    borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: mock.line, backgroundColor: colors.paper,
    shadowColor: colors.abyss, shadowOpacity: 0.11, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  markerGroup: { minWidth: 29, height: 29, borderRadius: 15, paddingHorizontal: 5, borderColor: mock.accent, backgroundColor: mock.tint },
  markerActive: { backgroundColor: colors.carbon, borderColor: colors.carbon },
  markerDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: mock.accent },
  markerDotActive: { backgroundColor: colors.emberTint },
  markerText: { fontVariant: ['tabular-nums'], fontSize: 11 },
  previewPosition: { position: 'absolute', left: 14, right: 14 },
  preview: { borderRadius: 18, backgroundColor: colors.paper, borderColor: mock.line, borderWidth: StyleSheet.hairlineWidth,
    shadowColor: colors.abyss, shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 5 },
  previewBody: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10 },
  previewPhoto: { width: 88, height: 85, borderRadius: 11, overflow: 'hidden', backgroundColor: mock.track,
    alignItems: 'center', justifyContent: 'center' },
  previewContent: { flex: 1, minWidth: 0, gap: 2 },
  previewAddress: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  previewArrow: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: mock.tint },
  close: { position: 'absolute', top: 5, right: 7, padding: 3 },
  clusterRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: mock.line },
});
