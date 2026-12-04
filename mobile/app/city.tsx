import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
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
  const s = useSession();
  const cities = useCities();
  const [lang, setLang] = useState(s.language);
  const [city, setCity] = useState<{ id: string; name: string } | null>(s.cityId ? { id: s.cityId, name: s.cityName } : null);
  useEffect(() => {
    if (!city && cities.data?.length) setCity({ id: cities.data[0].id, name: cities.data[0].name });
  }, [cities.data, city]);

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
          <Button title={s.onboardingDone ? 'Сохранить' : 'Войти по номеру'} onPress={() => save(!s.onboardingDone)} disabled={!city} />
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
