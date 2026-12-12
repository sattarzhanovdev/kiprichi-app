import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { get, post } from '@/api/client';
import { ArtName, ArtTile, Chip, Tone } from '@/components/MockKit';
import { Button, Header, Screen, T, toast } from '@/components/ui';
import { colors } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

const ROLES: { type: string; title: string; text: string; art: ArtName }[] = [
  { type: 'REALTOR', title: 'Риелтор', text: 'Частный специалист: объекты, лиды, CRM в телефоне', art: 'man' },
  { type: 'AGENCY', title: 'Агентство недвижимости', text: 'Команда риелторов, общая база и роли сотрудников', art: 'office' },
  { type: 'COMPANY', title: 'Риелторская компания', text: 'Несколько офисов и команд', art: 'terrace' },
  { type: 'DEVELOPER', title: 'Застройщик', text: 'ЖК, корпуса, планировки, отдел продаж', art: 'building' },
];
const ROLE_STATUS: Record<string, [string, Tone]> = { DRAFT: ['Черновик', 'muted'], PENDING: ['На проверке', 'accent'], NEEDS_INFO: ['Нужны уточнения', 'accent'], APPROVED: ['Одобрено', 'green'], REJECTED: ['Отклонено', 'red'], REVOKED: ['Отозвано', 'red'] };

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
    <Screen header={<Header title="Профессиональная роль" />} contentStyle={{ paddingHorizontal: 20 }}
      footer={<Button title="Продолжить" onPress={go} disabled={!sel} loading={loading} />}>
      <T v="caption" color={colors.muted}>Кабинет для работы</T>
      <T v="display" style={{ fontSize: 30, lineHeight: 36 }}>Кто вы?</T>
      <T v="bodySm" color={colors.muted} style={{ marginTop: 6, marginBottom: 18 }}>После проверки документов откроется профессиональный кабинет. Личный кабинет покупателя останется.</T>
      {ROLES.map(({ type, title, text, art }) => {
        const ex = existing(type);
        const on = sel === type;
        return (
          <Pressable key={type} onPress={() => setSel(type)} accessibilityRole="radio" accessibilityState={{ selected: on }}
            style={({ pressed }) => [st.role, on && st.roleOn, pressed && { opacity: 0.85 }]}>
            <ArtTile name={art} size={64} style={{ backgroundColor: on ? colors.paper : colors.canvas, shadowOpacity: 0 }} />
            <View style={{ flex: 1 }}>
              <T v="body" weight={600} color={colors.ink}>{title}</T>
              <T v="caption" color={colors.muted}>{text}</T>
              {ex ? <View style={{ marginTop: 6 }}><Chip label={ROLE_STATUS[ex.status][0]} t={ROLE_STATUS[ex.status][1]} /></View> : null}
            </View>
            <View style={[st.radio, on && { borderColor: colors.ember }]}>{on ? <View style={st.dot} /> : null}</View>
          </Pressable>
        );
      })}
    </Screen>
  );
}

const st = StyleSheet.create({
  role: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingRight: 14, marginBottom: 10, borderRadius: 16,
    backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.paper,
    shadowColor: '#5B4A36', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  roleOn: { borderColor: colors.ember, backgroundColor: '#FBF1E8' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.ember },
});
