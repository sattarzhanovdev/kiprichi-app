import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';

import { get, idem, patch, post } from '@/api/client';
import { AddressPicker } from '@/components/AddressPicker';
import { DynamicFields, validateFields } from '@/components/DynamicFields';
import { MediaManager } from '@/components/MediaManager';
import { Button, Checkbox, Chip, Header, Input, KV, Loader, ProgressSteps, Screen, Segmented, Sheet, T, toast } from '@/components/ui';
import { track } from '@/lib/analytics';
import { money } from '@/lib/format';
import { useCategoryForm, useDistricts } from '@/lib/hooks';
import { usePay } from '@/lib/pay';
import { colors, radius } from '@/theme/tokens';

const TITLES = ['', 'Категория', 'Адрес и параметры', 'Фото и видео', 'Цена и описание', 'Контакты и предпросмотр'];

/** SELL-03…07: мастер публикации частника (шаги 2–5) + отправка на модерацию с проверкой лимита. */
export default function SellWizard() {
  const { id, step: stepParam } = useLocalSearchParams<{ id: string; step?: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const [step, setStep] = useState(Number(stepParam || 2));
  const p = useQuery({ queryKey: ['property', id], queryFn: () => get(`/properties/${id}/`, undefined, { b2c: true }) });
  const form = useCategoryForm(p.data?.category_code);
  const districts = useDistricts(p.data?.city);
  const quota = useQuery({ queryKey: ['quota'], queryFn: () => get('/me/listing-quota/', undefined, { b2c: true }) });
  const [v, setV] = useState<any>(null);
  const [errors, setErrors] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [limitOpen, setLimitOpen] = useState(false);
  const { pay } = usePay();

  useEffect(() => {
    if (p.data && !v) setV({ ...p.data, attributes: p.data.attributes || {} });
  }, [p.data, v]);

  if (p.isLoading || !v) return <Loader />;
  const set = (patchObj: any) => setV((x: any) => ({ ...x, ...patchObj }));
  const setAttr = (code: string, val: any) => setV((x: any) => ({ ...x, attributes: { ...x.attributes, [code]: val } }));
  const photos = (p.data.media || []).filter((m: any) => m.kind === 'photo');

  const save = async (fields: string[]) => {
    const body = Object.fromEntries(fields.map((f) => [f, v[f]]));
    const r = await patch(`/properties/${id}/`, body, { b2c: true });
    qc.setQueryData(['property', id], r);
    return r;
  };

  const next = async () => {
    setErrors({});
    try {
      setSaving(true);
      if (step === 2) {
        const e: any = validateFields(form.data?.fields || [], v.attributes);
        if (!v.address?.trim()) e.address = 'Укажите адрес';
        if (Object.keys(e).length) return setErrors(e);
        await save(['address', 'district', 'lat', 'lng', 'attributes', 'hide_exact_address']);
      }
      if (step === 3 && photos.length < 1) return toast('Добавьте хотя бы одно фото');
      if (step === 4) {
        if (!v.price) return setErrors({ price: 'Укажите цену' });
        await save(['price', 'currency', 'bargain', 'title', 'description']);
      }
      if (step === 5) return publish();
      setStep(step + 1);
    } catch (e: any) {
      setErrors(e.fields || {});
      toast(e.message);
    } finally {
      setSaving(false);
    }
  };

  const publish = async () => {
    await save(['contact_name', 'contact_phone', 'channels', 'telegram']);
    const q = quota.data;
    if (q && q.used >= q.limit && p.data.listing?.status !== 'PENDING') {
      setLimitOpen(true);
      return;
    }
    try {
      await post(`/properties/${id}/listing/`, { title: v.title, description: v.description, channels: v.channels }, { headers: { 'Idempotency-Key': idem() }, b2c: true });
      track('listing_submitted', id);
      qc.invalidateQueries({ queryKey: ['my-properties'] });
      router.replace({ pathname: '/sell/done', params: { id } });
    } catch (e: any) {
      if (e.code === 'plan_limit_reached') setLimitOpen(true);
      else {
        setErrors(e.fields || {});
        toast(e.message);
      }
    }
  };

  const buyWithBricks = async () => {
    try {
      await post('/rewards/redeem/', { item: quota.data.extra_bonus_item }, { headers: { 'Idempotency-Key': idem() }, b2c: true });
      setLimitOpen(false);
      await quota.refetch();
      toast('Слот добавлен — отправляем на модерацию');
      await publish();
    } catch (e: any) {
      toast(e.message);
    }
  };

  const back = () => (step > 2 ? setStep(step - 1) : router.back());

  return (
    <Screen
      header={<Header title={TITLES[step]} onBack={back} subtitle={`Шаг ${step} из 5`} />}
      footer={<Button title={step === 5 ? 'Отправить на проверку' : 'Далее'} onPress={next} loading={saving} />}
    >
      <ProgressSteps step={step} total={5} />
      <View style={{ height: 24 }} />

      {step === 2 ? (
        <>
          <AddressPicker
            value={{ address: v.address, lat: v.lat, lng: v.lng, district: v.district }}
            onChange={(a) => set({ address: a.address, lat: a.lat, lng: a.lng, district: a.district })}
            cityId={v.city}
            error={errors.address}
          />
          <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8 }}>Район</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            {(districts.data || []).map((d: any) => <Chip key={d.id} label={d.name} selected={v.district === d.id} onPress={() => set({ district: d.id })} />)}
          </View>
          <Checkbox checked={v.hide_exact_address} onChange={(x) => set({ hide_exact_address: x })} label="Не показывать номер дома в объявлении" />
          <View style={{ height: 16 }} />
          {form.isLoading ? <Loader inline /> : <DynamicFields fields={form.data?.fields || []} values={v.attributes} onChange={setAttr} errors={errors} />}
        </>
      ) : null}

      {step === 3 ? (
        <>
          <T v="body" color={colors.graphite} style={{ marginBottom: 16 }}>Хорошие фото — главное в объявлении. Снимайте при дневном свете, добавьте планировку.</T>
          <MediaManager propertyId={id!} media={p.data.media} onChanged={() => p.refetch()} />
        </>
      ) : null}

      {step === 4 ? (
        <>
          <Segmented value={v.currency} onChange={(c) => set({ currency: c })} options={[{ value: 'USD', label: 'Доллары $' }, { value: 'KGS', label: 'Сомы' }]} />
          <View style={{ height: 16 }} />
          <Input label={`Цена${v.deal_type === 'RENT' ? ' в месяц' : ''} *`} value={v.price ? String(Math.round(Number(v.price))) : ''} keyboardType="number-pad" onChangeText={(t) => set({ price: t.replace(/\D/g, '') || null })} error={errors.price} />
          <Checkbox checked={v.bargain} onChange={(x) => set({ bargain: x })} label="Возможен торг" />
          <View style={{ height: 16 }} />
          <Input label="Заголовок" value={v.title} onChangeText={(t) => set({ title: t })} placeholder="2-комн. квартира, евроремонт" maxLength={120} hint="Можно оставить пустым — сформируем автоматически" />
          <Input label="Описание" value={v.description} onChangeText={(t) => set({ description: t })} multiline placeholder="Расскажите о состоянии, соседях, инфраструктуре" hint="Телефоны и ссылки в тексте запрещены" />
        </>
      ) : null}

      {step === 5 ? (
        <>
          <Input label="Имя для связи" value={v.contact_name} onChangeText={(t) => set({ contact_name: t })} />
          <Input label="Телефон" value={v.contact_phone} onChangeText={(t) => set({ contact_phone: t })} keyboardType="phone-pad" />
          <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8 }}>Способы связи</T>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
            {[['call', 'Звонок'], ['whatsapp', 'WhatsApp'], ['telegram', 'Telegram']].map(([c, l]) => (
              <Chip key={c} label={l} selected={v.channels.includes(c)} onPress={() => set({ channels: v.channels.includes(c) ? v.channels.filter((x: string) => x !== c) : [...v.channels, c] })} />
            ))}
          </View>
          {v.channels.includes('telegram') ? <Input label="Telegram username" value={v.telegram} onChangeText={(t) => set({ telegram: t.replace('@', '') })} autoCapitalize="none" /> : null}

          <T v="heading" style={{ marginTop: 16, marginBottom: 12 }}>Предпросмотр</T>
          <View style={{ borderWidth: 1, borderColor: colors.mist, borderRadius: radius.card, overflow: 'hidden' }}>
            {photos[0] ? <Image source={{ uri: photos[0].url }} style={{ width: '100%', aspectRatio: 4 / 3 }} contentFit="cover" /> : null}
            <View style={{ padding: 12 }}>
              <T v="heading">{money(v.price, v.currency)}</T>
              <T v="body">{v.title || p.data.category_name}</T>
              <T v="bodySm">{v.address}</T>
            </View>
          </View>
          {quota.data ? (
            <View style={{ marginTop: 16 }}>
              <KV label="Бесплатных публикаций" value={`${quota.data.used} из ${quota.data.limit} использовано`} />
            </View>
          ) : null}
          <T v="caption" style={{ marginTop: 12 }}>Объявление проверит модератор, обычно в течение нескольких часов. Мы пришлём уведомление.</T>
        </>
      ) : null}

      <Sheet visible={limitOpen} onClose={() => setLimitOpen(false)} title="Лимит бесплатных объявлений исчерпан">
        <T v="body" color={colors.graphite} style={{ marginBottom: 16 }}>Добавьте ещё один слот публикации — за кирпичи или деньгами.</T>
        {quota.data?.extra_bonus_cost ? <Button title={`За ${quota.data.extra_bonus_cost} кирпичей`} onPress={buyWithBricks} /> : null}
        {quota.data?.extra_price ? (
          <Button title={`Оплатить ${money(quota.data.extra_price, 'KGS')}`} variant="secondary" style={{ marginTop: 12 }}
            onPress={() => { setLimitOpen(false); pay({ product: 'extra_listing' }, `/sell/${id}?step=5`); }} />
        ) : null}
      </Sheet>
    </Screen>
  );
}
