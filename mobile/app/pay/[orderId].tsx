import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { CircleCheck, CircleX, Clock, Lock } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { get } from '@/api/client';
import { Button, Header, KV, Screen, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { money } from '@/lib/format';
import { colors } from '@/theme/tokens';

type Stage = 'checkout' | 'waiting' | 'unconfirmed' | 'paid' | 'failed';

/**
 * PAY-01…05. Доступ выдаётся только по серверному webhook — экран лишь опрашивает статус
 * (каждые 2 с; если за 90 с после закрытия страницы ответа нет — реже, раз в 10 с, с честным текстом).
 * Редирект с return_url сам ничего не активирует.
 */
export default function Pay() {
  const { orderId, next } = useLocalSearchParams<{ orderId: string; next?: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const [stage, setStage] = useState<Stage>('checkout');
  const started = useRef<number>(0);
  const order = useQuery({
    queryKey: ['order', orderId],
    queryFn: () => get(`/billing/orders/${orderId}/`, undefined, { b2c: true }),
    refetchInterval: stage === 'waiting' ? 2000 : stage === 'unconfirmed' ? 10_000 : false,
  });
  const o = order.data;

  useEffect(() => {
    if (!o) return;
    if (o.status === 'PAID' && stage !== 'paid') {
      setStage('paid');
      track('order_paid', o.id);
      qc.invalidateQueries();
    } else if (['FAILED', 'EXPIRED'].includes(o.status)) setStage('failed');
    else if (stage === 'waiting' && started.current && Date.now() - started.current > 90_000) setStage('unconfirmed');
  }, [o, stage, qc, order.dataUpdatedAt]);

  const pay = async () => {
    if (!o?.payment_url) return;
    started.current = 0; // пока открыта страница оплаты, время не считаем
    const ret = Linking.createURL('pay/return');
    setStage('waiting');
    await WebBrowser.openAuthSessionAsync(o.payment_url, ret);
    started.current = Date.now();
    order.refetch();
  };

  if (stage === 'waiting') {
    return (
      <Screen header={<Header title="Оплата" onBack={false} />}>
        <View style={{ alignItems: 'center', marginTop: 96 }}>
          <ActivityIndicator color={colors.ember} size="large" />
          <T v="heading" center style={{ marginTop: 24 }}>Ждём подтверждения банка</T>
          <T v="bodySm" center style={{ marginTop: 8 }}>Обычно это занимает несколько секунд. Не закрывайте экран.</T>
          <Button title="Вернуться к оплате" variant="ghost" onPress={pay} style={{ marginTop: 24 }} />
        </View>
      </Screen>
    );
  }
  if (stage === 'unconfirmed') {
    return (
      <Screen header={<Header title="Оплата" />} footer={<Button title="Проверить ещё раз" onPress={() => { started.current = Date.now(); setStage('waiting'); order.refetch(); }} />}>
        <View style={{ alignItems: 'center', marginTop: 72 }}>
          <Clock color={colors.ember} size={64} strokeWidth={1.5} />
          <T v="title" center style={{ marginTop: 24 }}>Подтверждения пока нет</T>
          <T v="body" color={colors.graphite} center style={{ marginTop: 8 }}>
            Если вы уже оплатили, второй раз платить не нужно: как только банк подтвердит платёж, мы пришлём уведомление.
          </T>
          <Button title="Вернуться к оплате" variant="ghost" onPress={pay} style={{ marginTop: 24 }} />
        </View>
      </Screen>
    );
  }
  if (stage === 'paid') {
    return (
      <Screen header={<Header title="Оплата" onBack={false} />} footer={<Button title="Готово" onPress={() => (next ? router.replace(next as any) : router.back())} />}>
        <View style={{ alignItems: 'center', marginTop: 72 }}>
          <CircleCheck color={colors.success} size={64} strokeWidth={1.5} />
          <T v="title" center style={{ marginTop: 24 }}>Оплата прошла</T>
          <T v="body" color={colors.graphite} center style={{ marginTop: 8 }}>{o?.title}</T>
          <T v="heading" center style={{ marginTop: 16 }}>{money(o?.amount, 'KGS')}</T>
          <T v="caption" center style={{ marginTop: 16 }}>Чек сохранён в «Мои покупки»</T>
        </View>
      </Screen>
    );
  }
  if (stage === 'failed') {
    return (
      <Screen header={<Header title="Оплата" />} footer={<Button title="Попробовать снова" onPress={() => router.back()} />}>
        <View style={{ alignItems: 'center', marginTop: 72 }}>
          <CircleX color={colors.danger} size={64} strokeWidth={1.5} />
          <T v="title" center style={{ marginTop: 24 }}>Оплата не прошла</T>
          <T v="body" color={colors.graphite} center style={{ marginTop: 8 }}>
            {o?.status === 'EXPIRED' ? 'Время на оплату истекло. Если деньги списались, они зачислятся после подтверждения банка.' : 'Банк отклонил платёж. Попробуйте ещё раз.'}
          </T>
        </View>
      </Screen>
    );
  }
  return (
    <Screen header={<Header title="Оформление заказа" />} footer={<Button title={o ? `Оплатить ${money(o.amount, 'KGS')}` : 'Загрузка…'} onPress={pay} disabled={!o?.payment_url} />}>
      <T v="title">{o?.title}</T>
      <View style={{ marginTop: 16 }}>
        <KV label="Сумма" value={o ? money(o.amount, 'KGS') : ''} />
        <KV label="Номер заказа" value={o ? String(o.id).slice(0, 8) : ''} />
        <KV label="Способ оплаты" value="Finik: приложение любого банка" />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 24 }}>
        <Lock color={colors.pewter} size={16} />
        <T v="caption" style={{ marginLeft: 8, flex: 1 }}>Оплата на защищённой странице платёжного провайдера. Мы не храним данные карты.</T>
      </View>
    </Screen>
  );
}
