import { useQuery } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { MapPin, Search } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, View } from 'react-native';
import { MapHandle, PropertyMap as MapView, PropertyMarker as Marker } from './PropertyMap';

import { get } from '@/api/client';
import { colors, radius } from '@/theme/tokens';

import { Button, Input, T } from './ui';
import { Pressable } from './Pressable';

export type AddressValue = {
  address: string;
  lat: number | null;
  lng: number | null;
  district: string | null;
};

type Suggestion = { title: string; subtitle: string; address: string; lat: number; lng: number; district_id: string | null; has_house: boolean; matches_house?: boolean; source?: 'osm' };

export function AddressPicker({ value, onChange, cityId, cityCenter, error }: {
  value: AddressValue; onChange: (v: AddressValue) => void; cityId?: string | null; cityCenter?: { lat: number; lng: number }; error?: string;
}) {
  const [submitted, setSubmitted] = useState('');
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [suggestionTerm, setSuggestionTerm] = useState('');
  const [pinState, setPinState] = useState<'idle' | 'searching' | 'approximate'>('idle');
  const sequence = useRef(0);
  const map = useRef<MapHandle>(null);
  const address = value.address.trim();
  useEffect(() => {
    if (!suggestionsOpen || address.length < 2) return;
    const timer = setTimeout(() => setSuggestionTerm(address), 250);
    return () => clearTimeout(timer);
  }, [suggestionsOpen, address]);

  const showSuggestions = suggestionsOpen && address.length >= 2 && suggestionTerm === address && !submitted;
  const suggested = useQuery({
    queryKey: ['address-suggestions', cityId, suggestionTerm],
    queryFn: ({ signal }) => get<Suggestion[]>('/geo/address-suggestions/', { q: suggestionTerm, city: cityId }, { b2c: true, signal }),
    enabled: showSuggestions,
    staleTime: 60_000,
  });
  const results = useQuery({
    queryKey: ['geocode', submitted, cityId],
    queryFn: () => get<Suggestion[]>('/geo/geocode/', { q: submitted, city: cityId }, { b2c: true }),
    enabled: submitted.length >= 3 && submitted === address,
    staleTime: 10 * 60_000,
  });
  const hasPoint = value.lat != null && value.lng != null;
  const center = hasPoint ? { lat: value.lat!, lng: value.lng! } : cityCenter || { lat: 42.8746, lng: 74.5698 };

  useEffect(() => {
    return () => { sequence.current += 1; };
  }, [cityId]);
  useEffect(() => {
    if (hasPoint) {
      map.current?.animateToRegion({ latitude: value.lat!, longitude: value.lng!, latitudeDelta: 0.003, longitudeDelta: 0.003 }, 300);
    }
  }, [hasPoint, value.lat, value.lng]);

  const search = () => {
    if (address.length < 3) return;
    setSuggestionsOpen(false);
    Keyboard.dismiss();
    if (submitted === address) void results.refetch();
    else setSubmitted(address);
  };

  const choose = (suggestion: Suggestion) => {
    sequence.current += 1;
    setSuggestionsOpen(false);
    setSubmitted('');
    Keyboard.dismiss();
    setPinState(suggestion.has_house ? 'idle' : 'approximate');
    onChange({
      address: suggestion.has_house || !/\d+[а-яa-z]?(?:[/\-]\d+)?$/i.test(address)
        ? suggestion.address : address,
      lat: suggestion.lat, lng: suggestion.lng, district: suggestion.district_id ?? value.district,
    });
  };

  const moved = async (lat: number, lng: number) => {
    Keyboard.dismiss();
    const attempt = ++sequence.current;
    setSuggestionsOpen(false);
    setSubmitted('');
    setPinState('searching');
    onChange({ ...value, lat, lng });
    try {
      const result = await get<Suggestion>('/geo/reverse/', { lat, lng, city: cityId }, { b2c: true });
      if (attempt !== sequence.current) return;
      onChange({
        address: address || result.address || '',
        lat, lng, district: result.district_id ?? value.district,
      });
      setPinState(result.has_house ? 'idle' : 'approximate');
    } catch {
      if (attempt === sequence.current) setPinState('approximate');
    }
  };

  const showResults = submitted.length >= 3 && submitted === address;
  const list = showResults ? results.data ?? [] : showSuggestions ? suggested.data ?? [] : [];
  return (
    <View>
      <Input label="Адрес *" value={value.address}
        onChangeText={(text) => {
          sequence.current += 1;
          setPinState('idle');
          setSuggestionsOpen(true);
          setSubmitted('');
          onChange({ ...value, address: text, lat: null, lng: null });
        }}
        onFocus={() => { if (!hasPoint) setSuggestionsOpen(true); }}
        onSubmitEditing={search} returnKeyType="search" placeholder="Улица и номер дома" error={error}
        suffix={(showResults && results.isFetching) || (showSuggestions && suggested.isFetching) ? <ActivityIndicator color={colors.ember} size="small" /> : null} />
      {list.length ? (
        <View style={{ marginBottom: 12, borderWidth: 1, borderColor: colors.mist, borderRadius: radius.card, overflow: 'hidden' }}>
          {list.map((suggestion) => (
            <Pressable key={`${suggestion.lat}:${suggestion.lng}:${suggestion.title}`} accessibilityRole="button"
              onPress={() => choose(suggestion)} style={{ flexDirection: 'row', alignItems: 'center', padding: 12, backgroundColor: colors.paper }}>
              <MapPin color={suggestion.matches_house ? colors.ember : colors.steel} size={18} />
              <View style={{ marginLeft: 10, flex: 1 }}>
                <T v="body" numberOfLines={1}>{suggestion.title}</T>
                <T v="caption">{[suggestion.subtitle, suggestion.has_house ? undefined : 'Улица · уточните номер дома'].filter(Boolean).join(' · ')}</T>
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}
      {showSuggestions && suggested.isFetched && !suggested.isFetching && !list.length ? (
        <T v="caption" style={{ marginBottom: 8 }}>Нет подсказок по этому запросу. Попробуйте поиск по полному адресу.</T>
      ) : null}
      <Button title="Найти адрес" variant="secondary" icon={<Search size={17} color={colors.ink} />}
        disabled={address.length < 3} loading={showResults && results.isFetching} onPress={search} style={{ marginBottom: 10 }} />
      {showResults && !results.isFetching && results.isFetched && !list.length ? (
        <T v="caption" style={{ marginBottom: 10 }}>Адрес не найден. Поставьте точку на карте.</T>
      ) : null}

      <View style={{ height: 250, borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.fog, marginBottom: 8 }}>
        <MapView ref={map} style={{ flex: 1 }} showsBuildings showsCompass
          initialRegion={{ latitude: center.lat, longitude: center.lng, latitudeDelta: hasPoint ? 0.003 : 0.1, longitudeDelta: hasPoint ? 0.003 : 0.1 }}
          onPress={!hasPoint ? (event) => { const point = event.nativeEvent.coordinate; void moved(point.latitude, point.longitude); } : undefined}
          onLongPress={(event) => { const point = event.nativeEvent.coordinate; void moved(point.latitude, point.longitude); }}>
          {hasPoint ? <Marker draggable coordinate={{ latitude: value.lat!, longitude: value.lng! }}
            onDragEnd={(event) => { const point = event.nativeEvent.coordinate; void moved(point.latitude, point.longitude); }}
            pinColor={colors.ember} /> : null}
        </MapView>
        {pinState === 'searching' ? <View style={{ position: 'absolute', top: 8, left: 8 }}><ActivityIndicator color={colors.ember} /></View> : null}
      </View>
      <T v="caption">
        {pinState === 'approximate' ? 'Проверьте номер дома и при необходимости передвиньте метку.' :
          hasPoint ? 'Перетащите метку, чтобы уточнить расположение.' : 'Нажмите на карту или выберите адрес из результатов.'}
      </T>
      <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL('https://www.openstreetmap.org/copyright'); }}
        style={{ alignSelf: 'flex-start', paddingTop: 4, marginBottom: 12 }}>
        <T v="micro">Поиск адресов © OpenStreetMap</T>
      </Pressable>
    </View>
  );
}
