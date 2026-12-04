import * as Linking from 'expo-linking';
import { RefreshCw, Wrench } from 'lucide-react-native';
import React from 'react';
import { Platform, View } from 'react-native';

import { Button, T } from '@/components/ui';
import { useAppConfig } from '@/lib/hooks';
import { colors } from '@/theme/tokens';

/** AUTH-09: обязательное обновление / техработы. */
export default function Blocked() {
  const cfg = useAppConfig();
  const maintenance = cfg.data?.maintenance?.enabled;
  return (
    <View style={{ flex: 1, backgroundColor: colors.abyss, padding: 24, justifyContent: 'center' }}>
      {maintenance ? <Wrench color={colors.ember} size={48} strokeWidth={1.5} /> : <RefreshCw color={colors.ember} size={48} strokeWidth={1.5} />}
      <T v="title" color={colors.paper} style={{ marginTop: 24 }}>{maintenance ? 'Идут технические работы' : 'Нужно обновить приложение'}</T>
      <T v="body" color={colors.mist} style={{ marginTop: 8 }}>
        {maintenance ? cfg.data?.maintenance?.message || 'Скоро всё заработает. Попробуйте чуть позже.' : 'Эта версия больше не поддерживается. Установите обновление, чтобы продолжить.'}
      </T>
      <Button
        title={maintenance ? 'Проверить снова' : 'Обновить'}
        style={{ marginTop: 32 }}
        onPress={() => (maintenance ? cfg.refetch() : Linking.openURL(Platform.OS === 'ios' ? 'https://apps.apple.com' : 'https://play.google.com'))}
      />
    </View>
  );
}
