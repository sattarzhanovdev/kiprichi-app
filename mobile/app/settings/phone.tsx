import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';

import { post } from '@/api/client';
import { Button, Header, Input, Screen, T, toast } from '@/components/ui';
import { formatPhone } from '@/lib/format';
import { useMe } from '@/lib/hooks';

const CODE_LENGTH = 4;

/** Настройки → «Изменить номер»: код приходит на новый номер, аккаунт и данные остаются прежними. */
export default function ChangePhone() {
  const router = useRouter();
  const qc = useQueryClient();
  const me = useMe();
  const [digits, setDigits] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const run = async (action: () => Promise<void>) => {
    setLoading(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Что-то пошло не так');
    } finally {
      setLoading(false);
    }
  };
  const request = () => run(async () => {
    const r = await post<{ phone: string }>('/me/phone/request/', { phone: `+996${digits}` }, { b2c: true });
    setSentTo(r.phone);
  });
  const confirm = () => run(async () => {
    qc.setQueryData(['me'], await post('/me/phone/confirm/', { phone: sentTo, code }, { b2c: true }));
    toast('Номер изменён');
    router.back();
  });

  return (
    <Screen header={<Header title="Изменить номер" />} footer={sentTo
      ? <Button title="Подтвердить" onPress={confirm} disabled={code.length !== CODE_LENGTH} loading={loading} />
      : <Button title="Получить код" onPress={request} disabled={digits.length !== 9} loading={loading} />}>
      {sentTo ? <>
        <T v="bodySm" style={{ marginBottom: 16 }}>Введите код, отправленный на {formatPhone(sentTo)}</T>
        <Input key="code" label="Код" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, CODE_LENGTH))} autoFocus
          keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="sms-otp" error={error} />
        <Button title="Указать другой номер" variant="ghost" style={{ alignSelf: 'flex-start' }}
          onPress={() => { setSentTo(null); setCode(''); setError(''); }} />
      </> : <>
        <T v="bodySm" style={{ marginBottom: 16 }}>
          {me.data?.phone ? `Сейчас вы входите по номеру ${formatPhone(me.data.phone)}. ` : ''}Объявления, переписка и кирпичи сохранятся.
        </T>
        <Input key="phone" label="Новый номер" value={digits.replace(/(\d{3})(?=\d)/g, '$1 ')} prefix={<T v="body" style={{ marginRight: 8 }}>+996</T>}
          onChangeText={(t) => setDigits(t.replace(/\D/g, '').slice(0, 9))} keyboardType="number-pad" placeholder="700 123 456" error={error} />
      </>}
    </Screen>
  );
}
