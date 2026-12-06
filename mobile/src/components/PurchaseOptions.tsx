import React, { useState } from 'react';
import { View } from 'react-native';

import { mockLine } from '@/components/MockCriteria';
import { mock, MockButton, MockSlider } from '@/components/Mockup';
import { Input, T, tabular } from '@/components/ui';
import { money, num } from '@/lib/format';

export function PurchaseOptions({ price, currency, bargain, priceKgs, onDragChange }: {
  price: string | number; currency: string; bargain: boolean; priceKgs: number; onDragChange?: (dragging: boolean) => void;
}) {
  const [mortgage, setMortgage] = useState(false);
  const minimum = 100000;
  const maximum = Math.max(10000000, Math.ceil(priceKgs / 100000) * 100000);
  const [amount, setAmount] = useState(Math.max(minimum, Math.round(priceKgs / 10000) * 10000));
  const [months, setMonths] = useState(60);
  const [rate, setRate] = useState('');
  const annual = Number(rate.replace(',', '.'));
  const monthly = annual / 1200;
  const payment = monthly ? amount * monthly / (1 - (1 + monthly) ** -months) : amount / months;
  const canCalculate = rate.trim() !== '' && Number.isFinite(annual) && annual >= 0 && annual <= 100;

  return (
    <View>
      <View style={mockLine} />
      <T v="subheading" weight={600}>Варианты покупки</T>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 9 }}>
        <MockButton title="Прямая покупка" selected={!mortgage} onPress={() => setMortgage(false)} />
        <MockButton title="Ипотека" selected={mortgage} onPress={() => setMortgage(true)} />
      </View>
      {!mortgage ? (
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 15 }}>
          <T v="heading" style={tabular}>{money(price, currency)}</T>
          {bargain ? <T v="bodySm">Возможен торг</T> : null}
        </View>
      ) : (
        <>
          <MockSlider onDragChange={onDragChange} label="Сумма финансирования" min={minimum} max={maximum} step={10000} value={amount}
            onChange={setAmount} format={(value) => `${num(value)} сом`} />
          <MockSlider onDragChange={onDragChange} label="Срок финансирования" min={12} max={360} step={12} value={months}
            onChange={setMonths} format={(value) => `${value} мес.`} />
          <View style={{ marginTop: 14 }}>
            <Input label="Годовая ставка, %" value={rate} onChangeText={(value) => setRate(value.replace(/[^\d,.]/g, '').slice(0, 5))}
              placeholder="Введите ставку" keyboardType="decimal-pad" />
          </View>
          {canCalculate ? <T v="subheading" style={tabular}>≈ {num(Math.round(payment))} сом в месяц</T> : null}
          <T v="caption" color={mock.muted}>Ориентировочный расчёт по введённым параметрам.</T>
        </>
      )}
      <View style={mockLine} />
    </View>
  );
}
