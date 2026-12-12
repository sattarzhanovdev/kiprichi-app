import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { FileText, Trash2 } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';

import { api, del, get, patch, post } from '@/api/client';
import { ArtTile, Panel } from '@/components/MockKit';
import { Button, Checkbox, Chip, Header, Input, KV, Loader, ProgressSteps, Screen, T, toast } from '@/components/ui';
import { track } from '@/lib/analytics';
import { useDict, useDistricts } from '@/lib/hooks';
import { useSession } from '@/stores/session';
import { colors, radius } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

const SPEC = [['SALE', 'Продажа'], ['RENT', 'Аренда'], ['NEW_BUILDING', 'Новостройки'], ['COMMERCIAL', 'Коммерция']];
const TYPE: Record<string, string> = { REALTOR: 'Риелтор', AGENCY: 'Агентство', COMPANY: 'Риелторская компания', DEVELOPER: 'Застройщик' };
const FALLBACK_DOC_TYPES = [
  { code: 'passport', name: 'Паспорт' },
  { code: 'certificate', name: 'Свидетельство ИП / регистрация' },
  { code: 'license', name: 'Договор / доверенность' },
  { code: 'other', name: 'Другое' },
];

/** ROLE-02 (анкета), ROLE-03 (документы), ROLE-04 (проверка и отправка). */
export default function RoleWizard() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { cityId } = useSession();
  const q = useQuery({ queryKey: ['role-app', id], queryFn: () => get(`/roles/applications/${id}/`, undefined, { b2c: true }) });
  const districts = useDistricts(cityId);
  const docTypes = useDict('document_type');
  const [step, setStep] = useState(1);
  const [v, setV] = useState<any>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => { if (q.data && !v) setV({ ...q.data, org_data: q.data.org_data || {} }); }, [q.data, v]);
  if (q.isLoading || !v) return <Loader />;
  const isOrg = v.type !== 'REALTOR';
  const set = (p: any) => setV((x: any) => ({ ...x, ...p }));
  const setOrg = (p: any) => setV((x: any) => ({ ...x, org_data: { ...x.org_data, ...p } }));

  const saveForm = async () => {
    const e: Record<string, string> = {};
    if (!v.full_name?.trim()) e.full_name = 'Укажите ФИО';
    if (isOrg && !v.org_data.name) e.org_name = 'Укажите название';
    if (isOrg && !/^\d{14}$/.test(v.org_data.inn || '')) e.inn = 'ИНН — 14 цифр';
    setErrors(e);
    if (Object.keys(e).length) return false;
    await patch(`/roles/applications/${id}/`, {
      full_name: v.full_name, experience_years: Number(v.experience_years) || 0, specializations: v.specializations,
      district_ids: v.district_ids, about: v.about, public_phone: v.public_phone, whatsapp: v.whatsapp, telegram: v.telegram, org_data: v.org_data,
    }, { b2c: true });
    return true;
  };

  const upload = async (kind: string) => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['image/*', 'application/pdf'], copyToCacheDirectory: true });
    if (r.canceled) return;
    const f = r.assets[0];
    const form = new FormData();
    form.append('kind', kind);
    form.append('file', { uri: f.uri, name: f.name, type: f.mimeType || 'application/octet-stream' } as any);
    setBusy(true);
    try {
      await api.post(`/roles/applications/${id}/documents/`, form, { headers: { 'Content-Type': 'multipart/form-data' }, b2c: true } as any);
      q.refetch();
    } catch (e: any) { toast(e.message); } finally { setBusy(false); }
  };

  const next = async () => {
    setBusy(true);
    try {
      if (step === 1) { if (await saveForm()) setStep(2); }
      else if (step === 2) { if (!q.data.documents.length) toast('Загрузите хотя бы один документ'); else setStep(3); }
      else {
        await post(`/roles/applications/${id}/submit/`, { consent }, { b2c: true });
        track('role_applied', v.type);
        qc.invalidateQueries();
        router.replace({ pathname: '/role/status', params: { id } });
      }
    } catch (e: any) { toast(e.message); } finally { setBusy(false); }
  };

  return (
    <Screen header={<Header title={['', 'Анкета', 'Документы', 'Проверка'][step]} subtitle={`${TYPE[v.type]} · шаг ${step} из 3`} onBack={step > 1 ? () => setStep(step - 1) : undefined} />}
      footer={<Button title={step === 3 ? 'Отправить на проверку' : 'Далее'} onPress={next} loading={busy} disabled={step === 3 && !consent} />}>
      <ProgressSteps step={step} total={3} />
      <View style={{ height: 24 }} />
      {v.status === 'NEEDS_INFO' && v.decision_comment ? (
        <Panel style={{ flexDirection: 'row', gap: 12, padding: 12, marginBottom: 16, backgroundColor: colors.emberTint, shadowOpacity: 0, elevation: 0 }}>
          <ArtTile name="folders" size={48} style={{ backgroundColor: colors.paper }} />
          <View style={{ flex: 1 }}>
            <T v="bodySm" weight={600} color={colors.ink}>Комментарий модератора</T>
            <T v="bodySm" color={colors.muted}>{v.decision_comment}</T>
          </View>
        </Panel>
      ) : null}

      {step === 1 ? (
        <>
          <Input label="ФИО *" value={v.full_name} onChangeText={(t) => set({ full_name: t })} error={errors.full_name} />
          {isOrg ? (
            <>
              <Input label="Название организации *" value={v.org_data.name} onChangeText={(t) => setOrg({ name: t })} error={errors.org_name} />
              <Input label="ИНН *" value={v.org_data.inn} onChangeText={(t) => setOrg({ inn: t.replace(/\D/g, '').slice(0, 14) })} keyboardType="number-pad" error={errors.inn} hint="14 цифр" />
              <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8 }}>Форма</T>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
                {['ИП', 'ОсОО'].map((f) => <Chip key={f} label={f} selected={v.org_data.legal_form === f} onPress={() => setOrg({ legal_form: f })} />)}
              </View>
              <Input label="Юридический адрес" value={v.org_data.legal_address} onChangeText={(t) => setOrg({ legal_address: t })} />
              <Input label="Сайт" value={v.org_data.website} onChangeText={(t) => setOrg({ website: t })} autoCapitalize="none" />
            </>
          ) : null}
          <Input label="Опыт, лет" value={String(v.experience_years ?? '')} onChangeText={(t) => set({ experience_years: t.replace(/\D/g, '') })} keyboardType="number-pad" />
          <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8 }}>Специализация</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            {SPEC.map(([c, l]) => <Chip key={c} label={l} selected={v.specializations.includes(c)} onPress={() => set({ specializations: v.specializations.includes(c) ? v.specializations.filter((x: string) => x !== c) : [...v.specializations, c] })} />)}
          </View>
          <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8 }}>Районы работы</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            {(districts.data || []).map((d: any) => <Chip key={d.id} label={d.name} selected={(v.district_ids || []).includes(d.id)} onPress={() => set({ district_ids: (v.district_ids || []).includes(d.id) ? v.district_ids.filter((x: string) => x !== d.id) : [...(v.district_ids || []), d.id] })} />)}
          </View>
          <Input label="Телефон для клиентов" value={v.public_phone} onChangeText={(t) => set({ public_phone: t })} keyboardType="phone-pad" />
          <Input label="WhatsApp" value={v.whatsapp} onChangeText={(t) => set({ whatsapp: t })} keyboardType="phone-pad" />
          <Input label="Telegram" value={v.telegram} onChangeText={(t) => set({ telegram: t.replace('@', '') })} autoCapitalize="none" />
          <Input label="О себе" value={v.about} onChangeText={(t) => set({ about: t })} multiline />
        </>
      ) : null}

      {step === 2 ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <ArtTile name="folders" size={56} />
            <T v="bodySm" color={colors.muted} style={{ flex: 1 }}>Документы видят только сотрудники проверки. Они хранятся в закрытом хранилище.</T>
          </View>
          {(docTypes.data?.length ? docTypes.data : FALLBACK_DOC_TYPES).map((d: any) => <Button key={d.code} title={`Загрузить: ${d.name}`} variant="secondary" style={{ marginBottom: 8 }} onPress={() => upload(d.code)} />)}
          {q.data.documents.map((d: any) => (
            <Panel key={d.id} style={{ flexDirection: 'row', alignItems: 'center', padding: 12, marginTop: 8 }}>
              <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: colors.emberTint, alignItems: 'center', justifyContent: 'center' }}><FileText color={colors.ember} size={18} /></View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <T v="body" numberOfLines={1}>{d.name}</T>
                <T v="caption" color={colors.muted}>{(docTypes.data?.length ? docTypes.data : FALLBACK_DOC_TYPES).find((x: any) => x.code === d.kind)?.name || d.kind}</T>
              </View>
              <Pressable onPress={async () => { await del(`/roles/applications/${id}/documents/${d.id}/`, undefined, { b2c: true }); q.refetch(); }} hitSlop={8}>
                <Trash2 color={colors.danger} size={18} />
              </Pressable>
            </Panel>
          ))}
        </>
      ) : null}

      {step === 3 ? (
        <>
          <KV label="Роль" value={TYPE[v.type]} />
          <KV label="ФИО" value={v.full_name} />
          {isOrg ? <KV label="Организация" value={`${v.org_data.legal_form || ''} ${v.org_data.name}`} /> : null}
          {isOrg ? <KV label="ИНН" value={v.org_data.inn} /> : null}
          <KV label="Опыт" value={`${v.experience_years || 0} лет`} />
          <KV label="Документов" value={q.data.documents.length} />
          <View style={{ marginTop: 16 }}>
            <Checkbox checked={consent} onChange={setConsent} label="Подтверждаю достоверность данных и согласен на их проверку" />
          </View>
          <T v="caption" style={{ marginTop: 12 }}>Проверка обычно занимает 1 рабочий день. Мы пришлём уведомление.</T>
        </>
      ) : null}
    </Screen>
  );
}
