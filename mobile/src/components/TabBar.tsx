import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { mock } from '@/components/Mockup';
import { colors } from '@/theme/tokens';

import { T } from './ui';
import { Pressable } from './Pressable';

/** TabBar (ТЗ 6.4): активный пункт целиком в тёплой пилюле (как в App Store), бейджи-счётчики. */
export function TabBar({ state, descriptors, navigation, emitter, navigateToTab, dark }: any) {
  const insets = useSafeAreaInsets();
  const routeDark = dark ?? state.routes[state.index].name === 'reels';
  return (
    <View style={{ flexDirection: 'row', borderTopLeftRadius: routeDark ? 0 : 22, borderTopRightRadius: routeDark ? 0 : 22, backgroundColor: routeDark ? colors.abyss : colors.paper, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: routeDark ? colors.carbon : mock.line, paddingBottom: Math.max(insets.bottom, 8), paddingTop: 6, paddingHorizontal: 6 }}>
      {state.routes.map((route: any, index: number) => {
        const { options } = descriptors[route.key];
        if ((options as any).href === null) return null;
        const focused = state.index === index;
        const color = focused ? mock.accent : routeDark ? colors.steel : mock.muted;
        const badge = options.tabBarBadge;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={options.title}
            onPress={() => {
              const bus = emitter || navigation;
              const e = bus.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !e.defaultPrevented) {
                if (navigateToTab) navigateToTab(route.key);
                else navigation.navigate(route.name);
              }
            }}
            style={{ flex: 1, alignItems: 'center', paddingHorizontal: 3 }}
          >
            {/* Как в App Store: выделяется весь пункт — иконка и подпись в одной пилюле. */}
            <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: 3, paddingTop: 6, paddingBottom: 5, borderRadius: 18, overflow: 'hidden',
              backgroundColor: focused ? (routeDark ? colors.carbon : mock.tint) : 'transparent' }}>
              <View>
                {options.tabBarIcon?.({ focused, color, size: 22 })}
                {badge ? (
                  <View style={{ position: 'absolute', top: -6, right: -12, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: mock.accent, borderWidth: 1.5, borderColor: colors.paper, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
                    <T v="micro" color={colors.paper}>{String(badge)}</T>
                  </View>
                ) : null}
              </View>
              <T v="micro" weight={focused ? 600 : 500} color={color} numberOfLines={1}>{options.title}</T>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
