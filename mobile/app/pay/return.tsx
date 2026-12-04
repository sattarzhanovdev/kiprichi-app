import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';

/** Deep link возврата с платёжной страницы → PAY-03 (статус проверяется на сервере). */
export default function PayReturn() {
  const { order_id } = useLocalSearchParams<{ order_id?: string }>();
  return <Redirect href={order_id ? `/pay/${order_id}` : '/'} />;
}
