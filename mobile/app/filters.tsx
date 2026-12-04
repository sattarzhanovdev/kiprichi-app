import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';

import { get } from '@/api/client';
import { Button, Checkbox, Chip, Header, IconButton, Input, Row, Screen, Segmented, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { useCategories, useCategoryForm, useDistricts } from '@/lib/hooks';
import { Filters, toQuery, useSearch } from '@/stores/search';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

function toggle(arr: string[] | undefined, v: string) {
  const a = arr || [];
  return a.includes(v) ? a.filter((x) => x !== v) : [...a, v];
}

/** C-03: фильтры. Enum-фильтры строятся из схемы категории (8.3). Счётчик — /catalog/listings/count/. */
export default function FiltersScreen() {
  const router = useRouter();
  const store = useSearch();
  const { cityId } = useSession();
  const [f, setF] = useState<Filters>(store.filters);
  const cats = useCategories();
  const form = useCategoryForm(f.category || 'apartment');
  const districts = useDistricts(cityId);
  const count = useQuery({
    queryKey: ['count', toQuery(f, cityId)],
    queryFn: () => get('/catalog/listings/count/', toQuery(f, cityId)),
  });
  const up = (p: Partial<Filters>) => setF((x) => ({ ...x, ...p }));
  const enums = (form.data?.fields || []).filter((x: any) => x.filterable && x.type === 'enum' && ['renovation', 'building_type'].includes(x.code));

  return (
    <Screen
      header={<Header title="Фильтры" onBack={false} right={<IconButton label="Закрыть" onPress={() => router.back()}><X color={colors.ink} size={24} strokeWidth={1.5} /></IconButton>} />}
      footer={
        <Row gap={12}>
          <Button title="Сбросить" variant="secondary" style={{ flex: 1 }} onPress={() => setF({ deal: f.deal })} />
          <Button
            title={count.data ? `Показать ${count.data.count}` : 'Показать'}
            style={{ flex: 2 }}
            onPress={() => { store.replace(f); track('filter_apply'); router.back(); }}
          />
        </Row>
      }
    >
      <Segmented value={f.deal || 'SALE'} onChange={(v) => up({ deal: v as any })} options={[{ value: 'SALE', label: 'Купить' }, { value: 'RENT', label: 'Снять' }]} />

      <Label>Тип недвижимости</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(cats.data || []).map((c: any) => <Chip key={c.code} label={c.name} selected={f.category === c.code} onPress={() => up({ category: f.category === c.code ? undefined : c.code })} />)}
      </View>

      <Label>Комнат</Label>
      <Row>
        {['1', '2', '3', '4+'].map((r) => <Chip key={r} label={r} selected={f.rooms?.includes(r)} onPress={() => up({ rooms: toggle(f.rooms, r) })} style={{ flex: 1, justifyContent: 'center' }} />)}
      </Row>

      <Label>Цена</Label>
      <Segmented value={f.currency || 'USD'} onChange={(v) => up({ currency: v as any })} options={[{ value: 'USD', label: '$' }, { value: 'KGS', label: 'сом' }]} />
      <Row gap={12} style={{ marginTop: 12 }}>
        <View style={{ flex: 1 }}><Input placeholder="от" keyboardType="number-pad" value={f.price_min || ''} onChangeText={(t) => up({ price_min: t.replace(/\D/g, '') })} /></View>
        <View style={{ flex: 1 }}><Input placeholder="до" keyboardType="number-pad" value={f.price_max || ''} onChangeText={(t) => up({ price_max: t.replace(/\D/g, '') })} /></View>
      </Row>

      <Label>Площадь, м²</Label>
      <Row gap={12}>
        <View style={{ flex: 1 }}><Input placeholder="от" keyboardType="number-pad" value={f.area_min || ''} onChangeText={(t) => up({ area_min: t.replace(/\D/g, '') })} /></View>
        <View style={{ flex: 1 }}><Input placeholder="до" keyboardType="number-pad" value={f.area_max || ''} onChangeText={(t) => up({ area_max: t.replace(/\D/g, '') })} /></View>
      </Row>

      <Label>Район</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(districts.data || []).map((d: any) => <Chip key={d.id} label={d.name} selected={f.district?.includes(String(d.id))} onPress={() => up({ district: toggle(f.district, String(d.id)) })} />)}
      </View>

      {enums.map((e: any) => (
        <View key={e.code}>
          <Label>{e.label}</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {e.options.map((o: any) => {
              const key = e.code as 'renovation' | 'building_type';
              return <Chip key={o.code} label={o.label} selected={f[key]?.includes(o.code)} onPress={() => up({ [key]: toggle(f[key], o.code) } as any)} />;
            })}
          </View>
        </View>
      ))}

      <Label>Автор объявления</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {[['OWNER', 'Собственник'], ['REALTOR', 'Риелтор'], ['DEVELOPER', 'Застройщик']].map(([v, l]) => (
          <Chip key={v} label={l} selected={f.author_type?.includes(v)} onPress={() => up({ author_type: toggle(f.author_type, v) })} />
        ))}
      </View>

      <Label>Опубликовано</Label>
      <Row>
        {[['', 'Всё время'], ['1', 'Сутки'], ['7', 'Неделя'], ['30', 'Месяц']].map(([v, l]) => (
          <Chip key={v} label={l} selected={(f.published_since || '') === v} onPress={() => up({ published_since: v || undefined })} />
        ))}
      </Row>

      <View style={{ marginTop: 16 }}>
        <Checkbox checked={!!f.floor_not_first} onChange={(v) => up({ floor_not_first: v })} label="Не первый этаж" />
        <Checkbox checked={!!f.floor_not_last} onChange={(v) => up({ floor_not_last: v })} label="Не последний этаж" />
        <Checkbox checked={!!f.has_video} onChange={(v) => up({ has_video: v })} label="С видео" />
        <Checkbox checked={!!f.verified} onChange={(v) => up({ verified: v })} label="Только проверенные авторы" />
      </View>
      <Pressable />
    </Screen>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <T v="subheading" weight={600} style={{ marginTop: 24, marginBottom: 12 }}>{children}</T>;
}
