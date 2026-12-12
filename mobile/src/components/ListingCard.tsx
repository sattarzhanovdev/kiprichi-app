import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { BadgeCheck, Bookmark, Map } from 'lucide-react-native';
import React, { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { useFavorite } from '@/lib/hooks';
import { money, num, params } from '@/lib/format';
import { colors, radius } from '@/theme/tokens';

import { mock } from './Mockup';
import { T, Tag, tabular } from './ui';
import { Pressable } from './Pressable';

export type ListingCardData = {
  id: string;
  title: string;
  price: string;
  currency: string;
  price_usd: string;
  price_m2_usd: string | null;
  area: string | null;
  rooms: number | null;
  floor: number | null;
  floors_total: number | null;
  address: string;
  district_name: string | null;
  photos: string[];
  is_favorite: boolean;
  is_promoted: boolean;
  is_verified: boolean;
  author_type: string;
  author_type_label: string;
  category_code: string | null;
  deal_type: string;
  price_dropped?: boolean;
  status?: string;
};

/** ListingCard (ТЗ 6.4): фото 4:3 с каруселью, сердечко, цена, м², параметры, адрес, метки. */
export function ListingCard({ item, width, onPress, mockup }: { item: ListingCardData; width: number; onPress?: () => void; mockup?: boolean }) {
  const router = useRouter();
  const [page, setPage] = useState(0);
  const fav = useFavorite(item.id, item.is_favorite);
  const h = Math.round(width * (mockup ? 0.65 : 0.75));
  const photos = item.photos.length ? item.photos : [''];
  const addr = [item.district_name ? `${item.district_name} р-н` : null, item.address?.split(',')[0]].filter(Boolean).join(', ');
  return (
    <Pressable
      onPress={onPress || (() => router.push(`/listing/${item.id}`))}
      style={{ width }}
      accessibilityLabel={`${item.title}, ${money(item.price, item.currency)}`}
    >
      <View style={{ width, height: h, borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.fog }}>
        <FlatList
          data={photos}
          horizontal
          initialNumToRender={1}
          maxToRenderPerBatch={2}
          windowSize={3}
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(u, i) => u + i}
          onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item: uri }) => (
            <Pressable onPress={onPress || (() => router.push(`/listing/${item.id}`))}>
              <Image source={uri || null} recyclingKey={uri} cachePolicy="memory-disk" style={{ width, height: h }} contentFit="cover" transition={80} />
            </Pressable>
          )}
        />
        {mockup ? <View style={st.labels} pointerEvents="none">
          {item.author_type_label ? <T v="micro" color={colors.paper} style={st.label}>{item.author_type_label}</T> : null}
          {item.price_dropped ? <T v="micro" color={colors.paper} style={st.label}>Цена снижена</T> : null}
          {item.is_promoted ? <T v="micro" color={colors.paper} style={st.label}>Продвижение</T> : null}
        </View> : item.is_promoted ? (
          <View style={{ position: 'absolute', top: 12, left: 12 }}>
            <Tag label="Продвижение" tone="dark" />
          </View>
        ) : null}
        {!mockup ? <Pressable
          accessibilityLabel={fav.active ? 'Убрать из избранного' : 'Сохранить в избранное'}
          onPress={fav.toggle}
          hitSlop={6}
          style={st.bookmark}
        >
          <Bookmark size={22} color={fav.active ? colors.ember : colors.ink} fill={fav.active ? colors.ember : 'transparent'} strokeWidth={1.75} />
        </Pressable> : null}
        {photos.length > 1 ? (
          <View style={[st.dots, mockup && { alignSelf: 'flex-start', left: 11 }]}>
            {photos.slice(0, 5).map((_, i) => (
              <View key={i} style={[st.dot, i === Math.min(page, 4) && { backgroundColor: mockup ? mock.accent : colors.paper, opacity: 1 }]} />
            ))}
          </View>
        ) : null}
      </View>
      {mockup ? (
        <View style={{ marginTop: 7 }}>
          <View style={st.mockRow}>
            <Map size={13} strokeWidth={1.5} color={mock.muted} />
            <T v="caption" numberOfLines={1} style={{ flex: 1 }}>{addr || item.title}</T>
          </View>
          <View style={st.mockRow}>
            <T v="subheading" weight={600} style={tabular}>{money(item.price, item.currency)}</T>
            <T v="caption" numberOfLines={1} style={{ flex: 1, borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: mock.line, paddingLeft: 6 }}>
              {params(item) || item.title}
            </T>
            <Pressable accessibilityRole="button" accessibilityLabel={fav.active ? 'Убрать из избранного' : 'Сохранить в избранное'}
              onPress={fav.toggle} hitSlop={8} style={st.mockBookmark}>
              <Bookmark size={16} color={mock.accent} fill={fav.active ? mock.accent : 'transparent'} />
            </Pressable>
          </View>
        </View>
      ) : <>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 12, gap: 8 }}>
        <T v="heading" style={tabular}>{money(item.price, item.currency)}</T>
        {item.price_m2_usd && item.deal_type === 'SALE' ? (
          <T v="caption" style={tabular}>{num(item.price_m2_usd)} $/м²</T>
        ) : item.deal_type === 'RENT' ? <T v="caption">в месяц</T> : null}
      </View>
      <T v="body" numberOfLines={1} style={{ marginTop: 2 }}>{params(item) || item.title}</T>
      <T v="bodySm" numberOfLines={1}>{addr}</T>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
        <Tag label={item.author_type_label} />
        {item.is_verified ? <Tag label="Проверено" icon={<BadgeCheck size={14} color={colors.ember} strokeWidth={2} />} /> : null}
        {item.price_dropped ? <Tag label="Цена снижена" tone="success" /> : null}
      </View>
      </>}
    </Pressable>
  );
}

const st = StyleSheet.create({
  mockRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  mockBookmark: { width: 27, height: 27, borderRadius: 14, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  labels: { position: 'absolute', top: 12, left: 11, flexDirection: 'row', gap: 5 },
  label: { backgroundColor: colors.scrimSoft, borderColor: colors.glass, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3 },
  bookmark: { position: 'absolute', top: 10, right: 10, width: 40, height: 40, borderRadius: 20, backgroundColor: colors.glass, alignItems: 'center', justifyContent: 'center' },
  dots: { position: 'absolute', bottom: 12, alignSelf: 'center', flexDirection: 'row', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.paper, opacity: 0.55 },
});
