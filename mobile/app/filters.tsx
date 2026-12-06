import { Image } from 'expo-image';
import { ArrowLeft } from 'lucide-react-native';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { get } from '@/api/client';
import { MockCriteria, mockLine } from '@/components/MockCriteria';
import { mock, MockButton } from '@/components/Mockup';
import { Button, Checkbox, Chip, Input, Row, Screen, Segmented, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { useCategories, useCategoryForm, useDistricts } from '@/lib/hooks';
import { Filters, toQuery, useSearch } from '@/stores/search';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

function toggle(values: string[] | undefined, value: string) {
  return values?.includes(value) ? values.filter((item) => item !== value) : [...(values || []), value];
}

export default function FiltersScreen() {
  const router = useRouter();
  const [draggingSlider, setDraggingSlider] = useState(false);
  const { from } = useLocalSearchParams<{ from?: string }>();
  const insets = useSafeAreaInsets();
  const store = useSearch();
  const { cityId } = useSession();
  const [filters, setFilters] = useState<Filters>(store.filters);
  const [advanced, setAdvanced] = useState(false);
  const cats = useCategories();
  const form = useCategoryForm(filters.category || 'apartment');
  const districts = useDistricts(cityId);
  const params = toQuery(filters, cityId);
  const count = useQuery({ queryKey: ['count', params], queryFn: () => get('/catalog/listings/count/', params) });
  const update = (patch: Partial<Filters>) => setFilters((current) => ({ ...current, ...patch }));
  const enums = (form.data?.fields || []).filter((field: any) =>
    field.filterable && field.type === 'enum' && ['renovation', 'building_type'].includes(field.code));

  return (
    <Screen scrollEnabled={!draggingSlider} style={{ backgroundColor: mock.paper }} contentStyle={{ paddingHorizontal: 24, paddingTop: Math.max(insets.top, 8) }}>
      <View style={{ minHeight: 165, marginBottom: 7 }}>
        <Image source={require('../assets/mockup-illustrations/criteria-apartment.png')} contentFit="contain"
          accessibilityElementsHidden importantForAccessibility="no" pointerEvents="none"
          style={{ position: 'absolute', top: -34, right: -64, width: '79%', maxWidth: 285, height: 173 }} />
        <MockButton title="Вернуться" icon={ArrowLeft} leading onPress={() => router.back()} />
      </View>
      <T v="title">Выбор критериев</T>
      <T v="bodySm" style={{ marginTop: 3 }}>Укажите характеристики объекта, чтобы сузить результаты поиска.</T>
      <View style={mockLine} />
      <MockCriteria onDragChange={setDraggingSlider} filters={filters} update={update} categories={cats.data || []} />

      <MockButton title={advanced ? 'Свернуть дополнительные фильтры' : 'Дополнительные фильтры'}
        onPress={() => setAdvanced(!advanced)} style={{ marginTop: 10, marginBottom: 10 }} />
      {advanced ? <>
        <Segmented value={filters.deal || 'SALE'} onChange={(deal) => update({ deal: deal as Filters['deal'] })}
          options={[{ value: 'SALE', label: 'Купить' }, { value: 'RENT', label: 'Снять' }]} />
        <T v="subheading" weight={600} style={{ marginTop: 18 }}>Количество комнат</T>
        <View style={{ flexDirection: 'row', gap: 7, marginVertical: 8 }}>
          {['1', '2', '3', '4+'].map((value) => <Chip key={value} label={value} selected={filters.rooms?.includes(value)}
            onPress={() => update({ rooms: toggle(filters.rooms, value) })} />)}
        </View>
        <T v="subheading" weight={600} style={{ marginTop: 18 }}>Цена</T>
        <Segmented value={filters.currency || 'USD'} onChange={(currency) => update({ currency: currency as Filters['currency'] })}
          options={[{ value: 'USD', label: '$' }, { value: 'KGS', label: 'сом' }]} />
        <Row gap={10} style={{ marginTop: 8 }}>
          <View style={{ flex: 1 }}><Input placeholder="Цена от" keyboardType="number-pad" value={filters.price_min || ''}
            onChangeText={(value) => update({ price_min: value.replace(/\D/g, '') })} /></View>
          <View style={{ flex: 1 }}><Input placeholder="Цена до" keyboardType="number-pad" value={filters.price_max || ''}
            onChangeText={(value) => update({ price_max: value.replace(/\D/g, '') })} /></View>
        </Row>
        <Row gap={10}>
          <View style={{ flex: 1 }}><Input placeholder="Площадь от" keyboardType="number-pad" value={filters.area_min || ''}
            onChangeText={(value) => update({ area_min: value.replace(/\D/g, '') })} /></View>
          <View style={{ flex: 1 }}><Input placeholder="Площадь до" keyboardType="number-pad" value={filters.area_max || ''}
            onChangeText={(value) => update({ area_max: value.replace(/\D/g, '') })} /></View>
        </Row>
        <T v="subheading" weight={600}>Район</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginVertical: 9 }}>
          {(districts.data || []).map((item: any) => <Chip key={item.id} label={item.name}
            selected={filters.district?.includes(String(item.id))}
            onPress={() => update({ district: toggle(filters.district, String(item.id)) })} />)}
        </View>
        {enums.map((field: any) => (
          <View key={field.code} style={{ marginBottom: 10 }}>
            <T v="subheading" weight={600}>{field.label}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 7 }}>
              {field.options.map((item: any) => {
                const key = field.code as 'renovation' | 'building_type';
                return <Chip key={item.code} label={item.label} selected={filters[key]?.includes(item.code)}
                  onPress={() => update({ [key]: toggle(filters[key], item.code) })} />;
              })}
            </View>
          </View>
        ))}
        <T v="subheading" weight={600} style={{ marginBottom: 8 }}>Опубликовано</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
          {[['', 'Всё время'], ['1', 'Сутки'], ['7', 'Неделя'], ['30', 'Месяц']].map(([value, label]) =>
            <Chip key={value} label={label} selected={(filters.published_since || '') === value}
              onPress={() => update({ published_since: value || undefined })} />)}
        </View>
        <Checkbox checked={!!filters.floor_not_first} onChange={(value) => update({ floor_not_first: value })} label="Не первый этаж" />
        <Checkbox checked={!!filters.floor_not_last} onChange={(value) => update({ floor_not_last: value })} label="Не последний этаж" />
        <Checkbox checked={!!filters.has_video} onChange={(value) => update({ has_video: value })} label="С видео" />
        <Checkbox checked={!!filters.verified} onChange={(value) => update({ verified: value })} label="Только проверенные авторы" />
      </> : null}
      <Button title={count.data ? `Показать варианты · ${count.data.count}` : 'Показать варианты'} variant="dark"
        style={{ alignSelf: 'center', backgroundColor: mock.button, borderRadius: 22, paddingHorizontal: 24, marginTop: 12 }}
        onPress={() => { store.replace(filters); track('filter_apply'); if (from === 'home') router.replace('/search'); else router.back(); }} />
      <MockButton title="Сбросить" onPress={() => setFilters({ deal: filters.deal })}
        style={{ alignSelf: 'center', marginTop: 8, borderColor: colors.glass }} />
    </Screen>
  );
}
