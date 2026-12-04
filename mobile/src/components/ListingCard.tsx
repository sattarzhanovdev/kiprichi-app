import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { BadgeCheck, Heart } from 'lucide-react-native';
import React, { useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { useFavorite } from '@/lib/hooks';
import { money, num, params } from '@/lib/format';
import { colors, radius } from '@/theme/tokens';

import { T, Tag, tabular } from './ui';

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
export function ListingCard({ item, width, onPress }: { item: ListingCardData; width: number; onPress?: () => void }) {
  const router = useRouter();
  const [page, setPage] = useState(0);
  const fav = useFavorite(item.id, item.is_favorite);
  const h = Math.round((width * 3) / 4);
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
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(u, i) => u + i}
          onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item: uri }) => (
            <Pressable onPress={onPress || (() => router.push(`/listing/${item.id}`))}>
              <Image source={{ uri }} style={{ width, height: h }} contentFit="cover" transition={150} />
            </Pressable>
          )}
        />
        {item.is_promoted ? (
          <View style={{ position: 'absolute', top: 12, left: 12 }}>
            <Tag label="Продвижение" tone="dark" />
          </View>
        ) : null}
        <Pressable
          accessibilityLabel={fav.active ? 'Убрать из избранного' : 'В избранное'}
          onPress={fav.toggle}
          hitSlop={6}
          style={st.heart}
        >
          <Heart size={22} color={fav.active ? colors.ember : colors.ink} fill={fav.active ? colors.ember : 'transparent'} strokeWidth={1.75} />
        </Pressable>
        {photos.length > 1 ? (
          <View style={st.dots}>
            {photos.slice(0, 5).map((_, i) => (
              <View key={i} style={[st.dot, i === Math.min(page, 4) && { backgroundColor: colors.paper, opacity: 1 }]} />
            ))}
          </View>
        ) : null}
      </View>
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
    </Pressable>
  );
}

const st = StyleSheet.create({
  heart: { position: 'absolute', top: 10, right: 10, width: 40, height: 40, borderRadius: 20, backgroundColor: colors.glass, alignItems: 'center', justifyContent: 'center' },
  dots: { position: 'absolute', bottom: 12, alignSelf: 'center', flexDirection: 'row', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.paper, opacity: 0.55 },
});
