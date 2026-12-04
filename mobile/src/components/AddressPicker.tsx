import { useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import { get } from '@/api/client';
import { colors, radius } from '@/theme/tokens';

import { Input, T } from './ui';

export type AddressValue = {
  address: string;
  lat: number | null;
  lng: number | null;
  district: string | null;
};

type Suggestion = { title: string; subtitle: string; address: string; lat: number; lng: number; district_id: string | null; district_name: string | null; has_house: boolean };

function useDebounced<T>(v: T, ms = 450) {
  const [d, setD] = useState(v);
  useEffect(() => {
    const id = setTimeout(() => setD(v), ms);
    return () => clearTimeout(id);
  }, [v, ms]);
  return d;
}

/**
 * Адрес с подсказками (геокодер на backend) → координаты и район подставляются сами,
 * точка сразу видна на карте; пин можно перетащить — адрес уточнится обратным геокодингом.
 */
export function AddressPicker({ value, onChange, cityId, cityCenter, error }: {
  value: AddressValue; onChange: (v: AddressValue) => void; cityId?: string | null; cityCenter?: { lat: number; lng: number }; error?: string;
}) {
  const [text, setText] = useState(value.address || '');
  const [focused, setFocused] = useState(false);
  const [picked, setPicked] = useState(false);
  const [locating, setLocating] = useState(false);
  const q = useDebounced(text);
  const map = useRef<MapView>(null);
  const sugg = useQuery({
    queryKey: ['geocode', q, cityId],
    queryFn: () => get<Suggestion[]>('/geo/geocode/', { q, city: cityId }, { b2c: true }),
    enabled: focused && !picked && q.trim().length >= 3,
    staleTime: 10 * 60_000,
  });

  useEffect(() => setText(value.address || ''), [value.address]);
  const hasPoint = value.lat != null && value.lng != null;
  const center = hasPoint ? { lat: value.lat!, lng: value.lng! } : cityCenter || { lat: 42.8746, lng: 74.5698 };

  useEffect(() => {
    if (hasPoint) map.current?.animateToRegion({ latitude: value.lat!, longitude: value.lng!, latitudeDelta: 0.008, longitudeDelta: 0.008 }, 400);
  }, [hasPoint, value.lat, value.lng]);

  const choose = (s: Suggestion) => {
    setPicked(true);
    setFocused(false);
    setText(s.address);
    onChange({ address: s.address, lat: s.lat, lng: s.lng, district: s.district_id ?? value.district });
  };

  const moved = async (lat: number, lng: number) => {
    setLocating(true);
    onChange({ ...value, lat, lng });
    try {
      const r = await get('/geo/reverse/', { lat, lng, city: cityId }, { b2c: true });
      onChange({ address: r.address || value.address, lat, lng, district: r.district_id ?? value.district });
    } catch {
      /* координаты сохраняем даже без адреса */
    } finally {
      setLocating(false);
    }
  };

  const list = sugg.data || [];
  return (
    <View>
      <Input
        label="Адрес *"
        value={text}
        onChangeText={(t) => { setText(t); setPicked(false); onChange({ ...value, address: t }); }}
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 200)}
        placeholder="Улица и номер дома"
        error={error}
        suffix={sugg.isFetching ? <ActivityIndicator color={colors.ember} size="small" /> : null}
      />
      {focused && !picked && list.length ? (
        <View style={{ marginTop: -8, marginBottom: 16, borderWidth: 1, borderColor: colors.mist, borderRadius: radius.card, overflow: 'hidden' }}>
          {list.map((s, i) => (
            <Pressable key={`${s.lat}${s.lng}${i}`} onPress={() => choose(s)} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', padding: 12, backgroundColor: pressed ? colors.fog : colors.paper }, i > 0 && { borderTopWidth: 1, borderTopColor: colors.fog }]}>
              <MapPin color={colors.steel} size={18} strokeWidth={1.75} />
              <View style={{ marginLeft: 10, flex: 1 }}>
                <T v="body" numberOfLines={1}>{s.title}</T>
                <T v="caption" numberOfLines={1}>{s.subtitle}{!s.has_house ? ' · без номера дома' : ''}</T>
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}
      {focused && !picked && q.length >= 3 && !sugg.isFetching && sugg.isFetched && !list.length ? (
        <T v="caption" style={{ marginTop: -8, marginBottom: 12 }}>Не нашли адрес — отметьте точку на карте ниже</T>
      ) : null}

      <View style={{ height: 200, borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.fog, marginBottom: 8 }}>
        <MapView
          ref={map}
          style={{ flex: 1 }}
          initialRegion={{ latitude: center.lat, longitude: center.lng, latitudeDelta: hasPoint ? 0.008 : 0.12, longitudeDelta: hasPoint ? 0.008 : 0.12 }}
          onLongPress={(e) => moved(e.nativeEvent.coordinate.latitude, e.nativeEvent.coordinate.longitude)}
        >
          {hasPoint ? (
            <Marker
              draggable
              coordinate={{ latitude: value.lat!, longitude: value.lng! }}
              onDragEnd={(e) => moved(e.nativeEvent.coordinate.latitude, e.nativeEvent.coordinate.longitude)}
              pinColor={colors.ember}
            />
          ) : null}
        </MapView>
        {locating ? <View style={{ position: 'absolute', top: 8, right: 8 }}><ActivityIndicator color={colors.ember} /></View> : null}
      </View>
      <T v="caption" style={{ marginBottom: 16 }}>
        {hasPoint ? `Точка: ${value.lat!.toFixed(5)}, ${value.lng!.toFixed(5)} · перетащите пин, чтобы уточнить` : 'Выберите адрес из подсказок или удерживайте палец на карте, чтобы поставить точку'}
      </T>
    </View>
  );
}

