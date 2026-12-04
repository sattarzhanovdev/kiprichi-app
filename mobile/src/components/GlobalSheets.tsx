import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Briefcase, Check, Plus, User } from 'lucide-react-native';
import React from 'react';
import { Pressable, View } from 'react-native';

import { get, post } from '@/api/client';
import { track } from '@/lib/analytics';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

import { Button, Sheet, T, Tag, toast } from './ui';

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
    await setCabinet({ key: c.key, kind: c.kind, workspaceId: c.workspace_id, title: c.title });
    track('cabinet_switch', c.key);
    qc.clear();
    setOpen(false);
    router.replace(c.kind === 'b2b' ? '/cabinet' : '/');
  };
  return (
    <Sheet visible={open} onClose={() => setOpen(false)} title="Кабинеты">
      {(q.data?.cabinets || []).map((c: any) => {
        const active = c.key === cabinet.key;
        return (
          <Pressable key={c.key} onPress={() => choose(c)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.fog, alignItems: 'center', justifyContent: 'center' }}>
              {c.kind === 'b2c' ? <User color={colors.ink} size={22} strokeWidth={1.5} /> : <Briefcase color={colors.ink} size={22} strokeWidth={1.5} />}
            </View>
            <View style={{ flex: 1 }}>
              <T v="subheading">{c.title}</T>
              <T v="bodySm">{c.subtitle}</T>
            </View>
            {c.kind === 'b2b' && c.status !== 'APPROVED' ? <Tag label="На проверке" tone="warning" /> : null}
            {active ? <Check color={colors.ember} size={22} /> : null}
          </Pressable>
        );
      })}
      <Pressable onPress={() => { setOpen(false); router.push('/role'); }} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.mist, alignItems: 'center', justifyContent: 'center' }}>
          <Plus color={colors.ink} size={22} strokeWidth={1.5} />
        </View>
        <T v="subheading">Подключить профессиональную роль</T>
      </Pressable>
    </Sheet>
  );
}
