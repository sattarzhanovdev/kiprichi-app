import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';

import { get, post } from '@/api/client';
import { TextInput, Button, Header, Screen, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { formatPhone } from '@/lib/format';
import { useSession } from '@/stores/session';
import { colors, radius, type } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

const LEN = 4;

/** AUTH-05: ввод OTP с автоподстановкой, таймером повтора и лимитом попыток. */
export default function Otp() {
  const { phone, resend } = useLocalSearchParams<{ phone: string; resend?: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const s = useSession();
  const [code, setCode] = useState('');
  const [left, setLeft] = useState(Number(resend || 60));
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const ref = useRef<any>(null);

  useEffect(() => {
    const id = setInterval(() => setLeft((x) => (x > 0 ? x - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, []);

  const verify = async (c: string) => {
    setLoading(true);
    setError('');
    try {
      const r = await post('/auth/otp/verify/', { phone, code: c, device: { device_id: s.deviceId, platform: Platform.OS } });
      await s.setTokens(r.access, r.refresh);
      s.setAccount(r.account);
      track('otp_verified');
      qc.invalidateQueries();
      const acc = r.account;
      if (acc.last_workspace_id && acc.last_active_role !== 'b2c') {
        // Подтягиваем название и тип кабинета, чтобы шапка и профиль сразу показывали «АН «Ордо»», а не общий ярлык.
        const list = await get('/me/cabinets/', undefined, { b2c: true }).catch(() => null);
        const c = list?.cabinets?.find((x: any) => x.key === acc.last_active_role);
        await s.setCabinet({ key: acc.last_active_role, kind: 'b2b', workspaceId: acc.last_workspace_id, title: c?.title, orgType: c?.org_type });
      }
      if (r.is_new) {
        router.replace('/auth/profile-setup');
      } else {
        router.dismissAll?.();
        if (acc.last_workspace_id && acc.last_active_role !== 'b2c') router.replace('/cabinet');
        else if (router.canGoBack()) router.back();
        else router.replace('/(tabs)');
        s.runPending();
      }
    } catch (e: any) {
      setError(e.message + (e.details?.attempts_left !== undefined ? ` · осталось попыток: ${e.details.attempts_left}` : ''));
      setCode('');
    } finally {
      setLoading(false);
    }
  };

  const onChange = (t: string) => {
    const v = t.replace(/\D/g, '').slice(0, LEN);
    setCode(v);
    if (v.length === LEN) verify(v);
  };

  const again = async () => {
    try {
      const r = await post('/auth/otp/request/', { phone, consent: true });
      setLeft(r.resend_in);
      setError('');
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <Screen header={<Header />}>
      <T v="title">Введите код</T>
      <T v="bodySm" style={{ marginTop: 8, marginBottom: 32 }}>Код подтверждения для номера {formatPhone(phone)}</T>
      <Pressable onPress={() => ref.current?.focus()} style={{ flexDirection: 'row', gap: 12 }}>
        {Array.from({ length: LEN }).map((_, i) => (
          <View key={i} style={{ width: 52, height: 56, borderRadius: radius.input, backgroundColor: colors.paper, borderWidth: 1.2, borderColor: error ? colors.danger : i === code.length ? colors.ember : colors.line, alignItems: 'center', justifyContent: 'center' }}>
            <T v="title">{code[i] || ''}</T>
          </View>
        ))}
      </Pressable>
      <TextInput
        ref={ref}
        value={code}
        onChangeText={onChange}
        autoFocus
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={LEN}
        style={[type.body, { position: 'absolute', opacity: 0, height: 1, width: 1 }]}
        testID="otp-input"
      />
      {error ? <T v="caption" color={colors.danger} style={{ marginTop: 12 }}>{error}</T> : null}
      <View style={{ marginTop: 32 }}>
        {left > 0 ? (
          <T v="bodySm">Отправить код повторно через 0:{left.toString().padStart(2, '0')}</T>
        ) : (
          <Button title="Отправить код ещё раз" variant="secondary" onPress={again} />
        )}
      </View>
      <Button title="Изменить номер" variant="ghost" onPress={() => router.back()} style={{ alignSelf: 'flex-start', marginTop: 8 }} />
      {loading ? <T v="caption" style={{ marginTop: 8 }}>Проверяем…</T> : null}
    </Screen>
  );
}
