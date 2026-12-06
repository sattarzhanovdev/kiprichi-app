import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { get, patch, post } from '@/api/client';
import { AddressPicker } from '@/components/AddressPicker';
import { DynamicFields, validateFields } from '@/components/DynamicFields';
import { MediaManager } from '@/components/MediaManager';
import { ArtTile, BlockTitle, Panel } from '@/components/MockKit';
import { Button, Checkbox, Chip, Header, Input, Loader, Screen, Segmented, T, toast } from '@/components/ui';
import { useCategories, useCategoryForm, useDistricts } from '@/lib/hooks';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

/** R-03: создание / редактирование CRM-объекта. Внутренние поля (собственник, комиссия, заметки) в каталог не попадают. */
export default function PropertyForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { cityId } = useSession();
  const cats = useCategories();
  const p = useQuery({ queryKey: ['crm-property', id], queryFn: () => get(`/properties/${id}/`), enabled: !!id });
  const [draft, setV] = useState<any>(id ? null : { deal_type: 'SALE', currency: 'USD', attributes: {}, channels: ['call', 'whatsapp'], tags: [] });
  const v = draft ?? p.data;
  const form = useCategoryForm(v?.category_code);
  const districts = useDistricts(v?.city || cityId);
  const [errors, setErrors] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [dups, setDups] = useState<any[]>([]);
  if (!v || (id && p.isLoading)) return <View style={{ flex: 1, backgroundColor: colors.canvas }}><Loader /></View>;
  const set = (o: any) => setV((x: any) => ({ ...(x ?? p.data), ...o }));

  const save = async () => {
    const e: any = validateFields(form.data?.fields || [], v.attributes || {});
    if (!v.category) e.category = 'Выберите категорию';
    if (!v.address) e.address = 'Укажите адрес';
    setErrors(e);
    if (Object.keys(e).length) return toast('Проверьте обязательные поля');
    setSaving(true);
    const body = {
      category: v.category, deal_type: v.deal_type, city: v.city || cityId, district: v.district, address: v.address, lat: v.lat ?? null, lng: v.lng ?? null,
      hide_exact_address: !!v.hide_exact_address, attributes: v.attributes, price: v.price || null, currency: v.currency,
      bargain: !!v.bargain, title: v.title || '', description: v.description || '', owner_name: v.owner_name || '',
      owner_phone: v.owner_phone || '', commission: v.commission || '', source: v.source || '', exclusive: !!v.exclusive,
      internal_notes: v.internal_notes || '', business_status: v.business_status || 'ACTIVE',
    };
    try {
      const r = id ? await patch(`/properties/${id}/`, body) : await post('/properties/', { ...body, channels: v.channels });
      qc.invalidateQueries({ queryKey: ['crm-properties'] });
      qc.invalidateQueries({ queryKey: ['crm-property', r.id] });
      if (!id && r.possible_duplicates?.length) {
        setDups(r.possible_duplicates);
        toast('Возможный дубль — проверьте список');
      }
      router.replace(`/b2b/property/${r.id}`);
    } catch (err: any) {
      setErrors(err.fields || {});
      toast(err.message);
    } finally { setSaving(false); }
  };

  return (
    <Screen header={<Header title={id ? 'Редактирование' : 'Новый объект'} subtitle={id ? undefined : 'Объект попадёт в ваш портфель'} />} contentStyle={{ paddingHorizontal: 20 }} footer={<Button title="Сохранить" onPress={save} loading={saving} />}>
      <Segmented value={v.deal_type} onChange={(d) => set({ deal_type: d })} options={[{ value: 'SALE', label: 'Продажа' }, { value: 'RENT', label: 'Аренда' }]} />
      <BlockTitle title="Категория" caption="Обязательно" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(cats.data || []).map((c: any) => <Chip key={c.code} label={c.name} selected={v.category === c.id} onPress={() => set({ category: c.id, category_code: c.code })} />)}
      </View>
      {errors.category ? <T v="caption" color={colors.danger}>{errors.category}</T> : null}

      <BlockTitle title="Адрес" />
      <Panel style={st.panel}>
      <AddressPicker
        value={{ address: v.address || '', lat: v.lat ?? null, lng: v.lng ?? null, district: v.district ?? null }}
        onChange={(a) => set({ address: a.address, lat: a.lat, lng: a.lng, district: a.district })}
        cityId={v.city || cityId}
        error={errors.address}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        {(districts.data || []).map((d: any) => <Chip key={d.id} label={d.name} selected={v.district === d.id} onPress={() => set({ district: d.id })} />)}
      </View>
      <Checkbox checked={!!v.hide_exact_address} onChange={(x) => set({ hide_exact_address: x })} label="Скрывать номер дома в каталоге" />
      </Panel>

      {v.category_code ? (
        <>
          <BlockTitle title="Параметры" />
          <Panel style={st.panel}>
            <DynamicFields fields={form.data?.fields || []} values={v.attributes || {}} onChange={(c, val) => set({ attributes: { ...v.attributes, [c]: val } })} errors={errors} />
          </Panel>
        </>
      ) : null}

      <BlockTitle title="Цена и описание" />
      <Panel style={st.panel}>
      <Segmented value={v.currency} onChange={(c) => set({ currency: c })} options={[{ value: 'USD', label: '$' }, { value: 'KGS', label: 'сом' }]} />
      <View style={{ height: 12 }} />
      <Input label="Цена" value={v.price ? String(Math.round(Number(v.price))) : ''} onChangeText={(t) => set({ price: t.replace(/\D/g, '') })} keyboardType="number-pad" />
      <Checkbox checked={!!v.bargain} onChange={(x) => set({ bargain: x })} label="Торг" />
      <Input label="Заголовок" value={v.title} onChangeText={(t) => set({ title: t })} />
      <Input label="Описание" value={v.description} onChangeText={(t) => set({ description: t })} multiline />
      </Panel>

      <BlockTitle title="Внутренние поля" />
      <View style={st.internal}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <ArtTile name="folders" size={48} style={{ backgroundColor: colors.paper }} />
          <T v="caption" color={colors.muted} style={{ flex: 1 }}>Видны только вам и коллегам с доступом. Никогда не публикуются.</T>
        </View>
        <Input fieldStyle={styles.internalInput} label="Собственник" value={v.owner_name} onChangeText={(t) => set({ owner_name: t })} />
        <Input fieldStyle={styles.internalInput} label="Телефон собственника" value={v.owner_phone} onChangeText={(t) => set({ owner_phone: t })} keyboardType="phone-pad" />
        <Input fieldStyle={styles.internalInput} label="Комиссия" value={v.commission} onChangeText={(t) => set({ commission: t })} placeholder="2% или 1000 $" />
        <Input fieldStyle={styles.internalInput} label="Источник" value={v.source} onChangeText={(t) => set({ source: t })} placeholder="Звонок, рекомендация…" />
        <Checkbox checked={!!v.exclusive} onChange={(x) => set({ exclusive: x })} label="Эксклюзивный договор" />
        <Input fieldStyle={styles.internalInput} label="Заметки" value={v.internal_notes} onChangeText={(t) => set({ internal_notes: t })} multiline />
      </View>

      {id ? (
        <View>
          <BlockTitle title="Фото и видео" />
          <MediaManager propertyId={id} media={p.data?.media || []} onChanged={async () => { await patch(`/properties/${id}/`, { media_changed: true }); p.refetch(); }} />
        </View>
      ) : (
        <Panel style={[st.panel, { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16 }]}>
          <ArtTile name="studio" size={48} />
          <T v="caption" color={colors.muted} style={{ flex: 1 }}>Фото и видео можно добавить сразу после сохранения объекта.</T>
        </Panel>
      )}
      {dups.length ? <T v="caption" color={colors.warning} style={{ marginTop: 12 }}>Похожие объекты: {dups.map((d) => d.address).join('; ')}</T> : null}
    </Screen>
  );
}


const styles = StyleSheet.create({
  internalInput: { backgroundColor: colors.paper, borderColor: colors.line },
});

const st = StyleSheet.create({
  panel: { padding: 14 },
  internal: { backgroundColor: colors.emberTint, borderRadius: 16, padding: 14 },
});
