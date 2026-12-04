import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';

import { patch } from '@/api/client';
import { Button, Header, Input, Screen, T } from '@/components/ui';
import { useSession } from '@/stores/session';

/** AUTH-06: заполнение профиля нового аккаунта + реферальный код. */
export default function ProfileSetup() {
  const router = useRouter();
  const qc = useQueryClient();
  const s = useSession();
  const [name, setName] = useState(s.account?.name || '');
  const [email, setEmail] = useState('');
  const [ref, setRef] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const save = async () => {
    setLoading(true);
    try {
      const acc = await patch('/me/', { name: name.trim(), email: email.trim() || undefined, city: s.cityId, language: s.language, referral_code: ref.trim() || undefined }, { b2c: true });
      s.setAccount(acc);
      qc.invalidateQueries({ queryKey: ['me'] });
      router.replace('/auth/permissions');
    } catch (e: any) {
      setErrors(Object.fromEntries(Object.entries(e.fields || {}).map(([k, v]: any) => [k, v[0]])));
      if (!Object.keys(e.fields || {}).length) setErrors({ name: e.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen header={<Header onBack={false} />} footer={<Button title="Продолжить" onPress={save} disabled={name.trim().length < 2} loading={loading} />}>
      <T v="title">Как вас зовут?</T>
      <T v="bodySm" style={{ marginTop: 8, marginBottom: 24 }}>Имя увидит специалист, если вы решите передать ему контакт</T>
      <Input label="Имя" value={name} onChangeText={setName} placeholder="Например, Азамат" autoFocus textContentType="name" error={errors.name} />
      <Input label="Email (необязательно)" value={email} onChangeText={setEmail} placeholder="mail@example.com" keyboardType="email-address" autoCapitalize="none" error={errors.email} hint="Для чеков и выгрузок" />
      <Input label="Код приглашения (если есть)" value={ref} onChangeText={(t) => setRef(t.toUpperCase())} placeholder="ABC1234" autoCapitalize="characters" hint="Вы и друг получите кирпичи" />
    </Screen>
  );
}
