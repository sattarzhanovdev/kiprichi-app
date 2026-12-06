import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { API_URL, post } from '@/api/client';
import { Button, Checkbox, Header, Input, ProgressSteps, Screen, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { useAppConfig } from '@/lib/hooks';
import { colors } from '@/theme/tokens';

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
    <Screen contentStyle={{ paddingHorizontal: 24 }} header={<Header />} footer={<Button title="Получить код" onPress={submit} disabled={!valid} loading={loading} testID="get-code" />}>
      <ProgressSteps step={1} total={3} />
      <T v="title" style={{ marginTop: 22 }}>Добро пожаловать!</T>
      <T v="bodySm" style={{ marginTop: 8, marginBottom: 24 }}>Отправим код подтверждения в WhatsApp</T>
      <Input
        accessibilityLabel="Номер телефона"
        fieldStyle={{ borderRadius: 24, borderColor: colors.fog, height: 44 }}
        value={mask(digits)}
        onChangeText={(t) => setDigits(t.replace(/\D/g, '').slice(0, 9))}
        keyboardType="number-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        placeholder="700 123 456"
        error={error}
        prefix={
          <View style={{ backgroundColor: colors.paper, borderRadius: 6, paddingHorizontal: 8, height: 32, justifyContent: 'center' }}>
            <T v="body" weight={500}>+996</T>
          </View>
        }
      />
      <Checkbox checked={consent} onChange={setConsent}>
        <T v="bodySm">
          Я принимаю{' '}
          <Text style={{ color: colors.ink, textDecorationLine: 'underline' }} onPress={() => openDoc('terms')}>условия использования</Text>
          {' '}и{' '}
          <Text style={{ color: colors.ink, textDecorationLine: 'underline' }} onPress={() => openDoc('privacy')}>политику конфиденциальности</Text>
        </T>
      </Checkbox>
      <Image
        source={require('../../assets/phone-floor-plan.webp')}
        contentFit="contain"
        accessible={false}
        style={{ height: 220, marginHorizontal: -12, marginTop: 21 }}
      />
    </Screen>
  );
}
