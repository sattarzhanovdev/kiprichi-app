import { Redirect } from 'expo-router';
import React from 'react';
import { ActivityIndicator, View } from 'react-native';

import { T } from '@/components/ui';
import { useAppConfig, useMe } from '@/lib/hooks';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';

function cmp(a: string, b: string) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}

/** AUTH-01: splash — проверка версии/техработ, восстановление сессии и кабинета. */
export default function Splash() {
  const cfg = useAppConfig();
  const { onboardingDone, access, cabinet } = useSession();
  const me = useMe();
  const { APP_VERSION } = require('@/api/client');

  if (cfg.isLoading || (access && me.isLoading)) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.abyss, alignItems: 'center', justifyContent: 'center' }}>
        <T v="display" color={colors.paper}>Кирпичи</T>
        <ActivityIndicator color={colors.ember} style={{ marginTop: 24 }} />
      </View>
    );
  }
  if (cfg.data?.maintenance?.enabled || (cfg.data && cmp(APP_VERSION, cfg.data.min_version) < 0)) {
    return <Redirect href="/blocked" />;
  }
  if (!onboardingDone) return <Redirect href="/welcome" />;
  if (access && me.data && !me.data.name) return <Redirect href="/auth/profile-setup" />;
  if (access && cabinet.kind === 'b2b') return <Redirect href="/cabinet" />;
  return <Redirect href="/(tabs)" />;
}
