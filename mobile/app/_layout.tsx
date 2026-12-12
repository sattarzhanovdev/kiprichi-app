import { useFonts } from 'expo-font';
import NetInfo from '@react-native-community/netinfo';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthBarrier, CabinetSwitcher } from '@/components/GlobalSheets';
import { ChatNotifications } from '@/components/ChatNotifications';
import { Banner, ToastHost } from '@/components/ui';
import { flush, track } from '@/lib/analytics';
import { useCities } from '@/lib/hooks';
import { useSession } from '@/stores/session';
import { colors, gilroyFiles } from '@/theme/tokens';

export const unstable_settings = { anchor: 'index' };

SplashScreen.preventAutoHideAsync().catch(() => {});

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const path = notification.request.content.data?.deep_link;
    const chatMessage = typeof path === 'string' && path.startsWith('/messages/');
    return { shouldShowBanner: !chatMessage, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: true };
  },
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (n, e: any) => n < 2 && (!e?.status || e.status >= 500),
      staleTime: 30_000,
    },
  },
});

function useOffline() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    try {
      return NetInfo.addEventListener((s) => setOffline(s.isConnected === false));
    } catch {
      return undefined;
    }
  }, []);
  return offline;
}

/** Push и deep links открывают тот же маршрут, что и уведомление в C-30 (ТЗ 7.2). */
function useDeepLinks() {
  const router = useRouter();
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const link = r.notification.request.content.data?.deep_link as string | undefined;
      if (link) router.push(link as any);
    });
    const app = AppState.addEventListener('change', (st) => st === 'background' && flush());
    return () => {
      sub.remove();
      app.remove();
    };
  }, [router]);
}

function useCitySync() {
  const ready = useSession((s) => s.ready);
  const cityId = useSession((s) => s.cityId);
  const cityName = useSession((s) => s.cityName);
  const setCity = useSession((s) => s.setCity);
  const cities = useCities();
  useEffect(() => {
    const list = cities.data;
    if (!ready || !list?.length) return;
    if (cityId && list.some((c: any) => c.id === cityId)) return;
    const match = list.find((c: any) => c.name === cityName) || list[0];
    setCity(match.id, match.name);
  }, [ready, cities.data, cityId, cityName, setCity]);
}

function Root() {
  const offline = useOffline();
  useDeepLinks();
  useCitySync();
  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      {offline ? <Banner text="Нет соединения — показываем сохранённые данные" /> : null}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}>
        <Stack.Screen name="auth" options={{ presentation: 'modal' }} />
        <Stack.Screen name="listing/[id]/gallery" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen name="filters" options={{ presentation: 'modal' }} />
      </Stack>
      <AuthBarrier />
      <CabinetSwitcher />
      <ToastHost />
      <ChatNotifications />
    </View>
  );
}

export default function Layout() {
  const [fontsLoaded] = useFonts({
    Manrope_400Regular: require('../assets/fonts/Manrope_400Regular.ttf'),
    Manrope_500Medium: require('../assets/fonts/Manrope_500Medium.ttf'),
    Manrope_600SemiBold: require('../assets/fonts/Manrope_600SemiBold.ttf'),
    ...gilroyFiles,
  });
  const ready = useSession((s) => s.ready);
  const hydrate = useSession((s) => s.hydrate);
  useEffect(() => {
    hydrate().then(() => track('app_open'));
  }, [hydrate]);
  useEffect(() => {
    if (fontsLoaded && ready) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded, ready]);
  if (!fontsLoaded || !ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="dark" />
          <Root />
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

