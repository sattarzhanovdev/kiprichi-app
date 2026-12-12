import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ArrowUpRight, Check, Plus } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { get, post } from '@/api/client';
import { track } from '@/lib/analytics';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

import { ArtName, ArtTile, Chip } from './MockKit';
import { mock } from './Mockup';
import { Button, Sheet, T, toast } from './ui';
import { Pressable } from './Pressable';

/** AUTH-10: гостевой барьер «Войдите, чтобы продолжить». */
export function AuthBarrier() {
  const { open, reason } = useSession((s) => s.authSheet);
  const close = useSession((s) => s.closeAuth);
  const router = useRouter();
  return (
    <Sheet visible={open} onClose={() => { close(); useSession.setState({ pendingAction: null }); }}>
      <T v="title">Войдите, чтобы продолжить</T>
      <T v="bodySm" style={{ marginTop: 8, marginBottom: 24 }}>
        {reason || 'Вход по номеру телефона займёт меньше минуты'}
      </T>
      <Button title="Войти по номеру" onPress={() => { close(); router.push('/auth/phone'); }} />
      <Button title="Не сейчас" variant="ghost" style={{ alignSelf: 'center', marginTop: 8 }} onPress={() => { close(); useSession.setState({ pendingAction: null }); }} />
    </Sheet>
  );
}

/** AUTH-08: переключатель кабинетов. */
export function CabinetSwitcher() {
  const open = useSession((s) => s.cabinetSheet);
  const setOpen = useSession((s) => s.openCabinets);
  const cabinet = useSession((s) => s.cabinet);
  const setCabinet = useSession((s) => s.setCabinet);
  const router = useRouter();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['cabinets'], queryFn: () => get('/me/cabinets/', undefined, { b2c: true }), enabled: open });
  const choose = async (c: any) => {
    if (c.kind === 'b2b' && c.status !== 'APPROVED') {
      setOpen(false);
      router.push('/role/status');
      return;
    }
    try {
      await post('/me/cabinets/', { key: c.key }, { b2c: true });
    } catch (e: any) {
      toast(e.message);
      return;
    }
    await setCabinet({ key: c.key, kind: c.kind, workspaceId: c.workspace_id, title: c.title, orgType: c.org_type });
    track('cabinet_switch', c.key);
    qc.clear();
    setOpen(false);
    router.replace(c.kind === 'b2b' ? '/cabinet' : '/');
  };
  return (
    <Sheet visible={open} onClose={() => setOpen(false)} title="Кабинеты">
      <T v="caption" color={mock.muted} style={{ marginTop: -10, marginBottom: 12 }}>Каждая роль — свой набор экранов</T>
      <View style={{ gap: 8 }}>
        {(q.data?.cabinets || []).map((c: any) => {
          const active = c.key === cabinet.key;
          const pending = c.kind === 'b2b' && c.status !== 'APPROVED';
          return (
            <Pressable key={c.key} onPress={() => choose(c)} accessibilityRole="button" accessibilityState={{ selected: active }}
              style={({ pressed }) => [sheet.row, active && sheet.active, pressed && { opacity: 0.7 }]}>
              <ArtTile name={c.kind === 'b2c' ? 'house' : cabinetArt[c.org_type as string] ?? 'man'} size={54}
                style={{ backgroundColor: colors.paper }} />
              <View style={{ flex: 1 }}>
                <T v="body" weight={600} color={colors.ink} numberOfLines={1}>{c.title}</T>
                <T v="caption" color={mock.muted} numberOfLines={1}>{c.subtitle}</T>
                {pending ? <View style={{ marginTop: 4 }}><Chip label="На проверке" t="accent" /></View> : null}
              </View>
              <View style={[sheet.radio, active && { backgroundColor: mock.accent, borderColor: mock.accent }]}>
                {active ? <Check color={colors.paper} size={14} strokeWidth={3} /> : null}
              </View>
            </Pressable>
          );
        })}
        <Pressable onPress={() => { setOpen(false); router.push('/role'); }} accessibilityRole="button"
          style={({ pressed }) => [sheet.row, sheet.add, pressed && { opacity: 0.7 }]}>
          <View style={sheet.plus}><Plus color={mock.accent} size={22} strokeWidth={1.7} /></View>
          <View style={{ flex: 1 }}>
            <T v="body" weight={600} color={colors.ink}>Подключить роль</T>
            <T v="caption" color={mock.muted}>Риелтор, агентство, компания или застройщик</T>
          </View>
          <ArrowUpRight size={16} color={mock.muted} />
        </Pressable>
      </View>
    </Sheet>
  );
}

const cabinetArt: Record<string, ArtName> = { AGENCY: 'office', COMPANY: 'terrace', DEVELOPER: 'building' };

const sheet = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingRight: 14, borderRadius: 16,
    backgroundColor: mock.paper, borderWidth: 1, borderColor: mock.paper },
  active: { borderColor: mock.accent, backgroundColor: '#FBF1E8' },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.2, borderColor: mock.line, alignItems: 'center', justifyContent: 'center' },
  add: { backgroundColor: 'transparent', borderColor: mock.line, borderStyle: 'dashed' },
  plus: { width: 54, height: 54, borderRadius: 11, backgroundColor: mock.tint, alignItems: 'center', justifyContent: 'center' },
});
