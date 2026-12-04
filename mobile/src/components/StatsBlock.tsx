import React from 'react';
import { View } from 'react-native';

import { num, pct } from '@/lib/format';
import { colors, radius } from '@/theme/tokens';

import { T, tabular } from './ui';

/** Плитки статистики с динамикой к прошлому периоду + мини-график по дням (без внешних библиотек). */
export function StatsBlock({ data, tiles }: { data: any; tiles?: [string, string][] }) {
  const list = tiles || [['impressions', 'Показы'], ['views', 'Просмотры'], ['contacts', 'Обращения'], ['leads', 'Лиды']];
  const max = Math.max(1, ...data.daily.map((d: any) => d.views));
  return (
    <View style={{ marginTop: 24 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {list.map(([k, label]) => {
          const p = pct(data.current[k] || 0, data.previous[k] || 0);
          return (
            <View key={k} style={{ width: '47.5%', backgroundColor: colors.fog, borderRadius: 16, padding: 16 }}>
              <T v="body" color={colors.graphite}>{label}</T>
              <T v="display" style={[tabular, { fontSize: 34, lineHeight: 44, marginTop: 4 }]}>{num(data.current[k] || 0)}</T>
              <T v="bodySm" color={p.tone === 'up' ? colors.success : p.tone === 'down' ? colors.danger : colors.graphite}>{p.text}</T>
            </View>
          );
        })}
      </View>
      <View style={{ marginTop: 16, borderWidth: 1, borderColor: colors.fog, borderRadius: radius.card, padding: 16 }}>
        <T v="caption" style={{ marginBottom: 12 }}>Просмотры по дням</T>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 80, gap: 6 }}>
          {data.daily.map((d: any) => (
            <View key={d.date} style={{ flex: 1, alignItems: 'center' }}>
              <View style={{ width: '100%', height: Math.max(2, (d.views / max) * 64), backgroundColor: colors.ink, borderRadius: 3 }} />
              <T v="micro" style={{ marginTop: 4 }}>{new Date(d.date).getDate()}</T>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}
