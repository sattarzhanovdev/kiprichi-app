import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Dimensions, View } from 'react-native';

import { get, patch, post } from '@/api/client';
import { ListingCard } from '@/components/ListingCard';
import { Avatar, Button, Chip, Header, Input, ListRow, Loader, Radio, Screen, T, toast } from '@/components/ui';
import { ago, formatPhone, STAGES } from '@/lib/format';
import { useDistricts } from '@/lib/hooks';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

const W = Dimensions.get('window').width;

/** R-23: карточка клиента / создание клиента + подбор объектов под запрос. */
export default function Client() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const router = useRouter();
  const qc = useQueryClient();
  const { cityId } = useSession();
  const districts = useDistricts(cityId);
  const q = useQuery({ queryKey: ['contact', id], queryFn: () => get(`/crm/contacts/${id}/`), enabled: !isNew });
  const match = useQuery({ queryKey: ['contact-match', id], queryFn: () => get(`/crm/contacts/${id}/match-properties/`), enabled: !isNew });
  const [v, setV] = useState<any>(isNew ? { name: '', phone: '', request: {}, legal_basis: 'CONSENT_VERBAL', notes: '' } : null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (q.data && !v) setV({ ...q.data, request: q.data.request || {} }); }, [q.data, v]);
  if (!v) return <Loader />;
  const setReq = (o: any) => setV({ ...v, request: { ...v.request, ...o } });

  const save = async () => {
    setSaving(true);
    try {
      const body = { name: v.name, phone: v.phone, request: v.request, legal_basis: v.legal_basis, notes: v.notes };
      const r = isNew ? await post('/crm/contacts/', body) : await patch(`/crm/contacts/${id}/`, body);
      qc.invalidateQueries({ queryKey: ['contacts'] });
      toast('Сохранено');
      if (isNew) router.replace(`/b2b/client/${r.id}`); else { q.refetch(); match.refetch(); }
    } catch (e: any) {
      if (e.code === 'duplicate') { toast('Такой клиент уже есть'); router.replace(`/b2b/client/${e.details.contact_id}`); }
      else toast(e.message);
    } finally { setSaving(false); }
  };

  return (
    <Screen header={<Header title={isNew ? 'Новый клиент' : 'Клиент'} />} footer={<Button title="Сохранить" onPress={save} loading={saving} disabled={!v.name || !v.phone} />}>
      {!isNew ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
          <Avatar name={v.name} size={56} />
          <View style={{ marginLeft: 12, flex: 1 }}>
            <T v="heading">{v.name}</T>
            <T v="bodySm">{formatPhone(v.phone)}</T>
          </View>
          <Button title="Позвонить" small variant="secondary" onPress={() => Linking.openURL(`tel:${v.phone}`)} />
        </View>
      ) : null}
      <Input label="Имя" value={v.name} onChangeText={(t) => setV({ ...v, name: t })} />
      <Input label="Телефон" value={v.phone} onChangeText={(t) => setV({ ...v, phone: t })} keyboardType="phone-pad" editable={isNew} />
      <T v="heading" style={{ marginTop: 8, marginBottom: 12 }}>Запрос</T>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        {[['SALE', 'Купить'], ['RENT', 'Снять']].map(([d, l]) => <Chip key={d} label={l} selected={v.request.deal === d} onPress={() => setReq({ deal: d })} />)}
        {[1, 2, 3, 4].map((r) => <Chip key={r} label={`${r}к`} selected={v.request.rooms === r} onPress={() => setReq({ rooms: v.request.rooms === r ? undefined : r })} />)}
      </View>
      <Input label="Бюджет до, $" value={v.request.budget_max ? String(v.request.budget_max) : ''} onChangeText={(t) => setReq({ budget_max: Number(t.replace(/\D/g, '')) || undefined })} keyboardType="number-pad" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {(districts.data || []).map((d: any) => {
          const ds = v.request.districts || [];
          return <Chip key={d.id} label={d.name} selected={ds.includes(d.id)} onPress={() => setReq({ districts: ds.includes(d.id) ? ds.filter((x: string) => x !== d.id) : [...ds, d.id] })} />;
        })}
      </View>
      <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8 }}>Основание обработки данных</T>
      <Radio label="Согласие клиента устно" selected={v.legal_basis === 'CONSENT_VERBAL'} onPress={() => setV({ ...v, legal_basis: 'CONSENT_VERBAL' })} />
      <Radio label="Договор" selected={v.legal_basis === 'CONTRACT'} onPress={() => setV({ ...v, legal_basis: 'CONTRACT' })} />
      <Input label="Заметки" value={v.notes} onChangeText={(t) => setV({ ...v, notes: t })} multiline />

      {!isNew ? (
        <>
          <T v="heading" style={{ marginTop: 16 }}>Лиды</T>
          {(q.data?.leads || []).map((l: any) => <ListRow key={l.id} title={l.summary || l.listing_title || l.source_label} subtitle={`${STAGES[l.stage]} · ${ago(l.created_at)}`} onPress={() => router.push(`/b2b/lead/${l.id}`)} />)}
          <T v="heading" style={{ marginTop: 24, marginBottom: 12 }}>Подходящие объекты · {match.data?.length ?? 0}</T>
          <View style={{ gap: 20 }}>{(match.data || []).slice(0, 5).map((l: any) => <ListingCard key={l.id} item={l} width={W - 32} />)}</View>
        </>
      ) : null}
    </Screen>
  );
}
