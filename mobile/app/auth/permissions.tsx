import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { Bell } from 'lucide-react-native';
import React from 'react';
import { Platform, View } from 'react-native';

import { post } from '@/api/client';
import { Button, Screen, T } from '@/components/ui';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

export async function registerPush() {
  try {
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== 'granted' || !Device.isDevice) return;
    const token = (await Notifications.getExpoPushTokenAsync()).data;
    await post('/me/devices/', { device_id: useSession.getState().deviceId, platform: Platform.OS, push_token: token }, { b2c: true });
  } catch {
    // в симуляторе / без projectId токен недоступен — не критично
  }
}

/** AUTH-07: разрешения (push). Геолокация запрашивается позже — при открытии карты. */
export default function Permissions() {
  const router = useRouter();
  const done = () => {
    router.dismissAll?.();
    router.replace('/(tabs)');
    useSession.getState().runPending();
  };
  return (
    <Screen
      footer={
        <View>
          <Button title="Разрешить" onPress={async () => { await registerPush(); done(); }} />
          <Button title="Позже" variant="ghost" style={{ alignSelf: 'center' }} onPress={done} />
        </View>
      }
    >
      <View style={{ marginTop: 64, width: 96, height: 96, borderRadius: 24, backgroundColor: colors.fog, alignItems: 'center', justifyContent: 'center' }}>
        <Bell color={colors.ember} size={44} strokeWidth={1.5} />
      </View>
      <T v="title" style={{ marginTop: 32 }}>Не пропустите важное</T>
      <T v="body" color={colors.graphite} style={{ marginTop: 8 }}>
        Сообщим о снижении цены в избранном, новых объектах по сохранённым поискам и статусе ваших объявлений.
      </T>
    </Screen>
  );
}
