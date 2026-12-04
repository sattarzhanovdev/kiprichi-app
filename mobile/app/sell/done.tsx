import { useLocalSearchParams, useRouter } from 'expo-router';
import { CircleCheck } from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';

import { Button, Screen, T } from '@/components/ui';
import { colors } from '@/theme/tokens';

/** SELL-08: объявление отправлено на проверку. */
export default function SellDone() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  return (
    <Screen footer={
      <View>
        <Button title="Мои объявления" onPress={() => router.replace(`/my-listings/${id}`)} />
        <Button title="На главную" variant="ghost" style={{ alignSelf: 'center' }} onPress={() => router.replace('/(tabs)')} />
      </View>
    }>
      <View style={{ alignItems: 'center', marginTop: 96 }}>
        <CircleCheck color={colors.success} size={72} strokeWidth={1.5} />
        <T v="title" center style={{ marginTop: 24 }}>Отправлено на проверку</T>
        <T v="body" color={colors.graphite} center style={{ marginTop: 8 }}>
          Модератор проверит объявление, обычно в течение нескольких часов. Мы пришлём уведомление, когда оно появится в каталоге.
        </T>
      </View>
    </Screen>
  );
}
