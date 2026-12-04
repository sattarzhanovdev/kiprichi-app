import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Briefcase, Building2, Construction, User } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';

import { get, post } from '@/api/client';
import { Button, Header, Screen, T, Tag, toast } from '@/components/ui';
import { colors, radius } from '@/theme/tokens';

const ROLES = [
  { type: 'REALTOR', title: 'Риелтор', text: 'Частный специалист: объекты, лиды, CRM в телефоне', Icon: User },
  { type: 'AGENCY', title: 'Агентство недвижимости', text: 'Команда риелторов, общая база и роли сотрудников', Icon: Briefcase },
  { type: 'COMPANY', title: 'Риелторская компания', text: 'Несколько офисов и команд', Icon: Building2 },
  { type: 'DEVELOPER', title: 'Застройщик', text: 'ЖК, корпуса, планировки, отдел продаж (веб-кабинет)', Icon: Construction },
];
const STATUS: Record<string, [string, any]> = { DRAFT: ['Черновик', 'neutral'], PENDING: ['На проверке', 'warning'], NEEDS_INFO: ['Нужны уточнения', 'warning'], APPROVED: ['Одобрено', 'success'], REJECTED: ['Отклонено', 'danger'], REVOKED: ['Отозвано', 'danger'] };

/** ROLE-01: выбор профессиональной роли. */
export default function RoleChoose() {
  const router = useRouter();
  const apps = useQuery({ queryKey: ['role-apps'], queryFn: () => get('/roles/applications/', undefined, { b2c: true }) });
  const [sel, setSel] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const existing = (t: string) => (apps.data || []).find((a: any) => a.type === t);
  const go = async () => {
    const ex = existing(sel!);
    if (ex && ex.status !== 'DRAFT') return router.push({ pathname: '/role/status', params: { id: ex.id } });
    setLoading(true);
    try {
      const r = ex || (await post('/roles/applications/', { type: sel }, { b2c: true }));
      router.push({ pathname: '/role/[id]', params: { id: r.id } });
    } catch (e: any) { toast(e.message); } finally { setLoading(false); }
  };
  return (
    <Screen header={<Header title="Профессиональная роль" />} footer={<Button title="Продолжить" onPress={go} disabled={!sel} loading={loading} />}>
      <T v="title">Кто вы?</T>
      <T v="bodySm" style={{ marginTop: 4, marginBottom: 16 }}>После проверки документов откроется профессиональный кабинет. Личный кабинет покупателя останется.</T>
      {ROLES.map(({ type, title, text, Icon }) => {
        const ex = existing(type);
        return (
          <Pressable key={type} onPress={() => setSel(type)} style={{ borderWidth: 1, borderColor: sel === type ? colors.ember : colors.mist, borderRadius: radius.card, padding: 16, marginBottom: 12, flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.fog, alignItems: 'center', justifyContent: 'center' }}>
              <Icon color={sel === type ? colors.ember : colors.ink} size={24} strokeWidth={1.5} />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <T v="subheading" weight={600}>{title}</T>
              <T v="bodySm">{text}</T>
              {ex ? <View style={{ marginTop: 6 }}><Tag label={STATUS[ex.status][0]} tone={STATUS[ex.status][1]} /></View> : null}
            </View>
          </Pressable>
        );
      })}
    </Screen>
  );
}
