import React from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/theme/tokens';

import { T } from './ui';

/** TabBar (ТЗ 6.4): 5 табов, иконка 24 + подпись 10/600, активный ember, бейджи-счётчики. */
export function TabBar({ state, descriptors, navigation, emitter, navigateToTab, dark }: any) {
  const insets = useSafeAreaInsets();
  const routeDark = dark ?? state.routes[state.index].name === 'reels';
  return (
    <View style={{ flexDirection: 'row', backgroundColor: routeDark ? colors.abyss : colors.paper, borderTopWidth: 1, borderTopColor: routeDark ? colors.carbon : colors.fog, paddingBottom: Math.max(insets.bottom, 8), paddingTop: 8 }}>
      {state.routes.map((route: any, index: number) => {
        const { options } = descriptors[route.key];
        if ((options as any).href === null) return null;
        const focused = state.index === index;
        const color = focused ? colors.ember : colors.steel;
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
            style={{ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 2 }}
          >
            <View>
              {options.tabBarIcon?.({ focused, color, size: 24 })}
              {badge ? (
                <View style={{ position: 'absolute', top: -6, right: -12, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.ember, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
                  <T v="micro" color={colors.paper}>{String(badge)}</T>
                </View>
              ) : null}
            </View>
            <T v="micro" color={color}>{options.title}</T>
          </Pressable>
        );
      })}
    </View>
  );
}
