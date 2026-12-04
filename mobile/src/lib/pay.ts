import { useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import { useState } from 'react';

import { idem, post } from '@/api/client';
import { toast } from '@/components/ui';

/** Создаёт заказ (Idempotency-Key) и открывает PAY-01. */
export function usePay() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const pay = async (body: { product?: string; plan?: string; period?: number; target_id?: string }, next?: string, b2b = false) => {
    setLoading(true);
    try {
      const o = await post('/billing/orders/', { ...body, return_url: Linking.createURL('pay/return') }, { headers: { 'Idempotency-Key': idem() }, b2c: !b2b });
      router.push({ pathname: '/pay/[orderId]', params: { orderId: o.id, next: next || '' } });
    } catch (e: any) {
      toast(e.message);
    } finally {
      setLoading(false);
    }
  };
  return { pay, loading };
}
