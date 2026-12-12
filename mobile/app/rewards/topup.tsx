import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Dimensions, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { idem, post } from '@/api/client';
import { mock } from '@/components/Mockup';
import { Pressable } from '@/components/Pressable';
import { T, tabular, toast } from '@/components/ui';
import { num } from '@/lib/format';
import { colors, type } from '@/theme/tokens';

const W = Dimensions.get('window').width;
const PAD = 24; // поля по макету (кадр 375 pt)
const MIN = 100;
const MAX = 500000;
const SUBTITLE = 'Кирпичи — внутренняя валюта приложения. Пополняйте кошелёк и тратьте кирпичи на продвижение и подписку.';
const SPEND = ['Рекламу', 'Покупку подписки'];
const EARN = ['Пополнении кошелька', 'Реферальная система', 'Выполнение квестов'];

/**
 * Пополнение кошелька — три экрана точно по макету «Корректировки» (Start screen):
 * 1 сом = 1 кирпичу → система кирпичей → сумма и бюджет. Начисление — после подтверждения оплаты сервером.
 */
export default function Topup() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const value = Number(amount || 0);
  const valid = value >= MIN && value <= MAX;

  const next = async () => {
    if (step < 2) { setStep(step + 1); return; }
    if (!valid) { toast(`Введите сумму от ${num(MIN)} до ${num(MAX)} сом`); return; }
    setLoading(true);
    try {
      const o = await post<{ order_id: string }>('/rewards/topup/', { amount: value, return_url: Linking.createURL('pay/return') },
        { headers: { 'Idempotency-Key': idem() }, b2c: true });
      router.push({ pathname: '/pay/[orderId]', params: { orderId: o.order_id, next: '/rewards' } });
    } catch (e: any) {
      toast(e?.message || 'Не удалось создать платёж');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: mock.paper }}>
      {/* Клавиатура не перекрывает поле: ScrollView сам добавляет отступ под неё и прокручивает к полю. */}
      <ScrollView ref={scroll} contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 16 }} keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive" showsVerticalScrollIndicator={false}>
        <View style={{ paddingHorizontal: PAD }}>
          {step > 0 ? (
            <Pressable onPress={() => setStep(step - 1)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Назад" style={{ alignSelf: 'flex-start', marginBottom: 8 }}>
              <T v="bodySm" color={colors.graphite}>‹ Назад</T>
            </Pressable>
          ) : null}
          <T v="display" color={colors.ink}>{step === 1 ? 'Система кирпичей' : 'Пополнение кошелька'}</T>
          <T v="body" color={colors.muted} style={{ marginTop: 6 }}>{SUBTITLE}</T>
        </View>

        {step === 0 ? (
          <View style={s.center}>
            <Image source={require('../../assets/topup/rate.png')} style={{ width: W * 0.74, aspectRatio: 277 / 103 }} contentFit="contain"
              accessibilityLabel="1 сом равен 1 кирпичу" />
            <T v="subheading" color={colors.ink} style={{ marginTop: 20 }}>1 сом = 1 кирпичу</T>
          </View>
        ) : step === 1 ? (
          <View style={{ flex: 1 }}>
            <Image source={require('../../assets/topup/bricks.png')} style={{ width: W * 1.2, aspectRatio: 426 / 239, marginTop: 12, marginLeft: W * 0.01 }} contentFit="contain" />
            <View style={{ alignItems: 'center', marginTop: 28, paddingHorizontal: PAD }}>
              <T v="subheading" color={colors.ink} center>Можно потратить только{'\n'}внутри приложения на:</T>
              <View style={s.pills}>{SPEND.map((x) => <View key={x} style={[s.pill, s.spend]}><T v="body" color={s.spendText.color}>{x}</T></View>)}</View>
              <T v="subheading" color={colors.ink} center style={{ marginTop: 20 }}>Можно получить баллы при:</T>
              <View style={s.pills}>{EARN.map((x) => <View key={x} style={[s.pill, s.earn]}><T v="body" color={s.earnText.color}>{x}</T></View>)}</View>
            </View>
          </View>
        ) : (
          <View style={{ flex: 1 }}>
            <View style={{ paddingHorizontal: PAD, marginTop: 22 }}>
              <View style={s.baseline}>
                <T style={[s.big, tabular]}>{num(value || 12000)}</T>
                <T style={[s.big, { color: colors.graphite }]}> сом</T>
              </View>
              <View style={[s.baseline, { marginTop: 4 }]}>
                <T style={[s.plus, tabular]}>+{num(value || 12000)}</T>
                <T style={[s.plus, { color: colors.graphite }]}> кирпичей</T>
                <Image source={require('../../assets/topup/brick.png')} style={{ width: 34, height: 28, marginLeft: 8 }} contentFit="contain" />
              </View>
            </View>
            <Image source={require('../../assets/topup/cards.png')} style={{ width: W * 1.8, aspectRatio: 663 / 253, marginLeft: -W * 0.32, marginTop: 36 }} contentFit="contain" />
            <View style={{ flex: 1 }} />
            <View style={{ paddingHorizontal: PAD, marginTop: 24 }}>
              <T v="bodySm" weight={600} color={colors.ink}>Ваш бюджет для пополнения</T>
              <View style={[s.baseline, { alignItems: 'center', marginTop: 10, gap: 8 }]}>
                <TextInput value={amount} onChangeText={(v) => setAmount(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad"
                  placeholder="Введите значение" placeholderTextColor={colors.steel} style={s.input} accessibilityLabel="Сумма пополнения в сомах"
                  onFocus={() => setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 350)} />
                <View style={s.kgs}><T v="body" weight={600} color={colors.paper}>KGS</T></View>
              </View>
              {amount && !valid ? <T v="caption" color={colors.danger} style={{ marginTop: 6 }}>От {num(MIN)} до {num(MAX)} сом</T> : null}
            </View>
          </View>
        )}

        <View style={{ paddingHorizontal: PAD, paddingTop: 20, paddingBottom: Math.max(insets.bottom, 16) }}>
          <Pressable onPress={next} disabled={loading} accessibilityRole="button" style={[s.cta, loading && { opacity: 0.6 }]}>
            <T v="bodySm" weight={600} color={colors.paper}>{loading ? 'Создаём платёж…' : 'Далее'}</T>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pills: { alignItems: 'center', gap: 10, marginTop: 12 },
  pill: { minHeight: 38, justifyContent: 'center', borderRadius: 10, paddingHorizontal: 18 },
  spend: { backgroundColor: '#F6D9C2' },
  spendText: { color: '#E07B39' },
  earn: { backgroundColor: '#D9EFCF' },
  earnText: { color: '#3E9B2F' },
  baseline: { flexDirection: 'row', alignItems: 'baseline' },
  big: { ...type.display, fontSize: 56, lineHeight: 62, fontWeight: '500', letterSpacing: -1, color: colors.ink },
  plus: { ...type.title, fontSize: 30, lineHeight: 36, fontWeight: '400', letterSpacing: -0.4, color: colors.ink },
  input: { ...type.body, color: colors.ink, flex: 1, height: 52, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth,
    borderColor: mock.line, backgroundColor: colors.paper, paddingHorizontal: 16 },
  kgs: { height: 52, minWidth: 72, borderRadius: 14, paddingHorizontal: 16, backgroundColor: '#ECA06A', alignItems: 'center', justifyContent: 'center' },
  cta: { height: 40, borderRadius: 20, backgroundColor: '#E2702A', alignItems: 'center', justifyContent: 'center' },
});
