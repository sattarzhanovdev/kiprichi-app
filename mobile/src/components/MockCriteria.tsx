import React from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { mock, MockButton, MockSlider } from '@/components/Mockup';
import { T } from '@/components/ui';
import { num } from '@/lib/format';
import { Filters } from '@/stores/search';

type Category = { code: string; name: string };
const sellerTypes = [
  { codes: ['OWNER'], name: 'Только собственник' },
  { codes: ['REALTOR'], name: 'Риелторы' },
  { codes: ['AGENCY', 'DEVELOPER'], name: 'Агентства и застройщики' },
];
const roomLabels = ['1', '2', '3', '4+'];

export function MockCriteria({ filters, categories, update, onDragChange }: {
  filters: Filters; categories: Category[]; update: (patch: Partial<Filters>) => void; onDragChange?: (dragging: boolean) => void;
}) {
  const currency = filters.currency || 'USD';
  const priceMax = currency === 'USD' ? 200000 : 10000000;
  const criteriaRooms = Math.max(0, roomLabels.indexOf(filters.rooms?.[0] || ''));
  return (
    <View>
      <T v="subheading" weight={600}>Тип недвижимости</T>
      <View style={styles.chips}>
        {categories.map((category) => <MockButton key={category.code} title={category.name}
          selected={filters.category === category.code}
          onPress={() => update({ category: filters.category === category.code ? undefined : category.code })} />)}
      </View>
      <MockSlider onDragChange={onDragChange} label="Количество комнат" min={0} max={4} step={1} value={filters.rooms?.length ? criteriaRooms + 1 : 0}
        onChange={(value) => update({ rooms: value ? [roomLabels[value - 1]] : undefined })}
        format={(value) => value ? `${roomLabels[value - 1]} комн.` : 'Любое'} />
      <MockSlider onDragChange={onDragChange} label="Квадратура" min={0} max={200} step={5} value={Number(filters.area_min || 0)}
        onChange={(value) => update({ area_min: value ? String(value) : undefined })}
        format={(value) => value ? `${value} м²` : 'Любая'} />
      <MockSlider onDragChange={onDragChange} label="Цена" min={0} max={priceMax} step={currency === 'USD' ? 1000 : 50000}
        value={Number(filters.price_max || 0)} onChange={(value) => update({ price_max: value ? String(value) : undefined })}
        format={(value) => value ? `${num(value)} ${currency === 'USD' ? '$' : 'сом'}` : 'Любая'} />
      <T v="subheading" weight={600} style={{ marginTop: 20, marginBottom: 5 }}>Продавец</T>
      {sellerTypes.map(({ codes, name }) => {
        const selected = codes.some((code) => filters.author_type?.includes(code));
        return (
          <View key={name} style={styles.seller}>
            <T v="bodySm" style={{ flex: 1 }}>{name}</T>
            <Switch value={selected} accessibilityLabel={name} trackColor={{ false: mock.line, true: mock.accent }}
              style={styles.switch} onValueChange={(on) => {
                const existing = (filters.author_type || []).filter((code) => !codes.includes(code));
                update({ author_type: on ? [...existing, ...codes] : existing });
              }} />
          </View>
        );
      })}
    </View>
  );
}

export const mockLine = StyleSheet.create({
  divider: { marginTop: 16, marginBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: mock.muted },
}).divider;

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 10 },
  seller: { flexDirection: 'row', alignItems: 'center', minHeight: 39 },
  switch: { transform: [{ scale: 0.78 }] },
});
