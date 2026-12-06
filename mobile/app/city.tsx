import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { patch } from '@/api/client';
import { Button, Header, Radio, Screen, Segmented, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { useCities } from '@/lib/hooks';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

/** AUTH-03: выбор языка и города. Повторно открывается из шапки главной. */
export default function City() {
  const router = useRouter();
  const { login } = useLocalSearchParams<{ login?: string }>();
  const s = useSession();
  const cities = useCities();
  const [lang, setLang] = useState(s.language);
  const [selectedCity, setCity] = useState<{ id: string; name: string } | null>(s.cityId ? { id: s.cityId, name: s.cityName } : null);
  const validSelected = selectedCity && (!cities.data?.length || cities.data.some((c: any) => c.id === selectedCity.id)) ? selectedCity : null;
  const city = validSelected ?? cities.data?.find((c: any) => c.name === s.cityName) ?? cities.data?.[0];

  const save = async (goLogin: boolean) => {
    if (city) await s.setCity(city.id, city.name);
    await s.setLanguage(lang);
    if (s.access) patch('/me/settings/', { city: city?.id, language: lang }, { b2c: true }).catch(() => {});
    if (!s.onboardingDone) {
      await s.finishOnboarding();
      track('onboarding_done');
      router.replace('/(tabs)');
      if (goLogin) setTimeout(() => router.push('/auth/phone'), 50);
    } else router.back();
  };

  return (
    <Screen
      header={<Header title="Язык и город" onBack={s.onboardingDone ? undefined : false} />}
      footer={
        <View>
          <Button title={s.onboardingDone ? 'Сохранить' : login ? 'Войти по номеру' : 'Продолжить'} onPress={() => save(!s.onboardingDone && login === '1')} disabled={!city} />
          {!s.onboardingDone ? <Button title="Продолжить без входа" variant="ghost" style={{ alignSelf: 'center' }} onPress={() => save(false)} /> : null}
        </View>
      }
    >
      <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8 }}>Язык</T>
      <Segmented value={lang} onChange={setLang} options={[{ value: 'ru', label: 'Русский' }, { value: 'ky', label: 'Кыргызча' }, { value: 'en', label: 'English' }]} />
      <T v="bodySm" weight={500} color={colors.ink} style={{ marginTop: 24, marginBottom: 8 }}>Город</T>
      {(cities.data || []).map((c: any) => (
        <Radio key={c.id} label={c.name} selected={city?.id === c.id} onPress={() => setCity({ id: c.id, name: c.name })} />
      ))}
    </Screen>
  );
}
