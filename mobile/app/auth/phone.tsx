import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { API_URL, post } from '@/api/client';
import { Button, Checkbox, Header, Input, Screen, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { useAppConfig } from '@/lib/hooks';
import { colors, type } from '@/theme/tokens';

function mask(d: string) {
  const p = [d.slice(0, 3), d.slice(3, 6), d.slice(6, 9)].filter(Boolean);
  return p.join(' ');
}

/** AUTH-04: вход по номеру телефона (+996) с согласием на условия. */
export default function Phone() {
  const router = useRouter();
  const cfg = useAppConfig();
  const [digits, setDigits] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const valid = digits.length === 9 && consent;

  const submit = async () => {
    setLoading(true);
    setError('');
    try {
      const r = await post('/auth/otp/request/', { phone: `+996${digits}`, consent: true, consent_version: cfg.data?.consent_version });
      track('otp_requested');
      router.push({ pathname: '/auth/otp', params: { phone: r.phone, resend: String(r.resend_in) } });
    } catch (e: any) {
      if (e.code === 'otp_too_often') router.push({ pathname: '/auth/otp', params: { phone: `+996${digits}`, resend: String(e.details?.retry_after || 60) } });
      else setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const openDoc = (doc: string) => WebBrowser.openBrowserAsync(`${API_URL}/legal/${doc}/`);

  return (
    <Screen header={<Header />} footer={<Button title="Получить код" onPress={submit} disabled={!valid} loading={loading} testID="get-code" />}>
      <T v="title">Вход в Кирпичи</T>
      <T v="bodySm" style={{ marginTop: 8, marginBottom: 24 }}>Отправим SMS с кодом подтверждения</T>
      <Input
        label="Номер телефона"
        value={mask(digits)}
        onChangeText={(t) => setDigits(t.replace(/\D/g, '').slice(0, 9))}
        keyboardType="number-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        placeholder="700 123 456"
        autoFocus
        error={error}
        prefix={
          <View style={{ backgroundColor: colors.paper, borderRadius: 6, paddingHorizontal: 8, height: 32, justifyContent: 'center' }}>
            <T v="body" weight={500}>+996</T>
          </View>
        }
      />
      <Checkbox checked={consent} onChange={setConsent}>
        <Text style={[type.bodySm]}>
          Я принимаю{' '}
          <Text style={{ color: colors.ink, textDecorationLine: 'underline' }} onPress={() => openDoc('terms')}>условия использования</Text>
          {' '}и{' '}
          <Text style={{ color: colors.ink, textDecorationLine: 'underline' }} onPress={() => openDoc('privacy')}>политику конфиденциальности</Text>
        </Text>
      </Checkbox>
      <T v="caption" style={{ marginTop: 16 }}>В тестовой среде код всегда 0000</T>
    </Screen>
  );
}
