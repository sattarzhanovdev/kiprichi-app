import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ArrowRight, ArrowUpRight, Building2, ChevronRight, Layers, Map as MapIcon, Maximize2, TrendingDown } from 'lucide-react-native';
import React from 'react';
import { Dimensions, FlatList, StyleSheet, View } from 'react-native';

import { mock } from '@/components/Mockup';
import { Pressable } from '@/components/Pressable';
import { T, tabular } from '@/components/ui';
import { money, num, plural } from '@/lib/format';
import { colors } from '@/theme/tokens';

/**
 * Секции главной по макету «Корректировки» (Figma): сетка новых предложений, редакционная карточка,
 * крупные карточки новостроек и карточка-список «Максимальная скидка» в духе App Store.
 * Приёмы — из APPLE-STYLE.md (крупные скругления, плоско, kicker над заголовком), цвета — наши.
 */
const W = Dimensions.get('window').width;
const PAD = 20;
const GRID_W = (W - PAD * 2 - 10) / 2;
const WIDE_W = W - PAD * 2;

type Listing = {
  id: string; title?: string; price?: string | number; currency?: string; photos?: string[];
  rooms?: number | null; area?: string | number | null; floor?: number | null; floors_total?: number | null;
  district_name?: string | null; address?: string; old_price?: string; discount_pct?: number;
};

function specs(item: Listing) {
  return [item.rooms ? `${item.rooms}-комн` : null, item.area ? `${num(item.area)} м²` : null,
    item.floor ? `${item.floor}${item.floors_total ? `/${item.floors_total}` : ''} эт` : null].filter(Boolean).join(' · ');
}

/** 2×2: фото на всю карточку, район сверху, цена и параметры снизу. */
export function ListingGrid({ items }: { items: Listing[] }) {
  const router = useRouter();
  return (
    <View style={s.grid}>
      {items.slice(0, 4).map((item) => (
        <Pressable key={item.id} style={s.gridCard} accessibilityRole="button" onPress={() => router.push(`/listing/${item.id}`)}>
          <Image source={item.photos?.[0]} recyclingKey={item.photos?.[0]} style={StyleSheet.absoluteFill} contentFit="cover" />
          <View style={s.shade} pointerEvents="none" />
          {item.district_name ? (
            <View style={s.gridChip}><Building2 size={11} color={colors.paper} strokeWidth={2} />
              <T v="micro" color={colors.paper} numberOfLines={1} style={{ flexShrink: 1 }}>{item.district_name}</T></View>
          ) : null}
          <View style={s.gridFoot}>
            <T v="subheading" color={colors.paper} style={tabular} numberOfLines={1}>{money(item.price, item.currency)}</T>
            <T v="micro" color={colors.glass} numberOfLines={1}>{specs(item)}</T>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

/** Редакционная карточка дня (как «Сегодня» в App Store): kicker, крупный заголовок, подзаголовок, чипы. */
export function EditorialCard({ kicker, title, subtitle, image, chips, onPress }: {
  kicker: string; title: string; subtitle?: string; image?: string; chips: string[]; onPress: () => void;
}) {
  return (
    <Pressable style={s.editorial} accessibilityRole="button" onPress={onPress}>
      <Image source={image} recyclingKey={image} style={StyleSheet.absoluteFill} contentFit="cover" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} pointerEvents="none" />
      <T v="micro" weight={600} color={colors.glass} style={s.kicker}>{kicker}</T>
      <T v="display" color={colors.paper} numberOfLines={2} style={{ marginTop: 6 }}>{title}</T>
      {subtitle ? <T v="bodySm" color={colors.glass} numberOfLines={2} style={{ marginTop: 6 }}>{subtitle}</T> : null}
      <View style={{ flex: 1 }} />
      <View style={s.chips}>
        {chips.filter(Boolean).map((c) => <View key={c} style={s.glassChip}><T v="caption" color={colors.paper}>{c}</T></View>)}
      </View>
    </Pressable>
  );
}

const areaRange = ([min, max]: [number, number]) => (Number(min) === Number(max) ? `${num(min)} м²` : `${num(min)}–${num(max)} м²`);

/** Новостройки: широкие карточки с фото и чипами параметров. */
export function ComplexCarousel({ items }: { items: any[] }) {
  const router = useRouter();
  return (
    <FlatList horizontal data={items} keyExtractor={(i) => i.id} showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: PAD, gap: 12 }} snapToInterval={WIDE_W * 0.86 + 12} decelerationRate="fast"
      renderItem={({ item }) => (
        <Pressable style={{ width: WIDE_W * 0.86 }} accessibilityRole="button" onPress={() => router.push(`/complex/${item.id}`)}>
          <Image source={item.cover_url} recyclingKey={item.cover_url} style={s.complexImage} contentFit="cover" />
          <View style={[s.chips, { marginTop: 10 }]}>
            {item.area_range ? <View style={s.lineChip}><Maximize2 size={12} color={colors.graphite} /><T v="caption">{areaRange(item.area_range)}</T></View>
              : item.price_m2_from > 0 ? <View style={s.lineChip}><Maximize2 size={12} color={colors.graphite} /><T v="caption">от {num(item.price_m2_from)} $/м²</T></View> : null}
            {item.district_name ? <View style={s.lineChip}><MapIcon size={12} color={colors.graphite} /><T v="caption">{item.district_name}</T></View> : null}
            {item.floors_max ? <View style={s.lineChip}><Building2 size={12} color={colors.graphite} /><T v="caption">{[
              `${item.floors_max} ${plural(item.floors_max, ['этаж', 'этажа', 'этажей'])}`,
              item.buildings_count > 1 ? `${item.buildings_count} ${plural(item.buildings_count, ['блок', 'блока', 'блоков'])}` : null,
            ].filter(Boolean).join(' / ')}</T></View> : item.deadline ? <View style={s.lineChip}><Layers size={12} color={colors.graphite} /><T v="caption">{item.deadline}</T></View> : null}
          </View>
          <View style={s.complexFoot}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T v="heading" numberOfLines={1}>{item.name}</T>
              {item.description || item.developer ? <T v="bodySm" numberOfLines={2}>{item.description || `Новые квартиры от ${item.developer}`}</T> : null}
            </View>
            <View style={s.arrowCircle}><ArrowUpRight size={16} color={colors.graphite} strokeWidth={1.8} /></View>
          </View>
        </Pressable>
      )} />
  );
}

/** «Воскресная доска»: вход в подборку объявлений за последние семь дней. */
export function BoardCard({ onPress }: { onPress: () => void }) {
  return (
    <Pressable style={s.board} accessibilityRole="button" onPress={onPress}>
      <Image source={require('../../assets/home-features/board.webp')} style={StyleSheet.absoluteFill} contentFit="cover" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} pointerEvents="none" />
      <T v="title" color={colors.paper}>Воскресная доска</T>
      <T v="bodySm" color={colors.glass} style={{ marginTop: 2 }}>Горячие варианты{'\n'}за последние семь дней</T>
      <View style={{ flex: 1 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T v="subheading" color={colors.paper}>Перейти</T>
        <View style={s.boardArrow}><ArrowRight size={12} color={colors.paper} /></View>
      </View>
    </Pressable>
  );
}

/** Карточка-список «Максимальная скидка»: строка — превью, название, параметры, старая и новая цена, процент. */
export function DealsCard({ kicker, title, items }: { kicker: string; title: string; items: Listing[] }) {
  const router = useRouter();
  return (
    <View style={s.deals}>
      <T v="micro" weight={600} color={mock.accent} style={s.kicker}>{kicker}</T>
      <T v="title" style={{ marginTop: 4, marginBottom: 6 }}>{title}</T>
      {items.map((item, i) => (
        <Pressable key={item.id} accessibilityRole="button" onPress={() => router.push(`/listing/${item.id}`)}
          style={[s.dealRow, i > 0 && s.dealDivider]}>
          <Image source={item.photos?.[0]} recyclingKey={item.photos?.[0]} style={s.dealThumb} contentFit="cover" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T v="body" weight={600} color={colors.ink} numberOfLines={1}>{item.title || item.address}</T>
            <T v="caption" numberOfLines={1}>{[item.district_name, specs(item)].filter(Boolean).join(' · ')}</T>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            {item.old_price ? <T v="micro" color={colors.steel} style={[tabular, s.strike]}>{money(item.old_price, item.currency)}</T> : null}
            <T v="body" weight={600} color={colors.ink} style={tabular}>{money(item.price, item.currency)}</T>
            {item.discount_pct ? (
              <View style={s.discount}><TrendingDown size={11} color={colors.success} strokeWidth={2.2} />
                <T v="micro" weight={600} color={colors.success}>−{item.discount_pct}%</T></View>
            ) : null}
          </View>
        </Pressable>
      ))}
    </View>
  );
}

/** Строка «Личный риелтор» как в примере: иллюстрация, заголовок, подпись, круглая стрелка. */
export function FeatureRow({ title, subtitle, image, onPress }: { title: string; subtitle: string; image: number; onPress: () => void }) {
  return (
    <Pressable style={s.featureRow} accessibilityRole="button" onPress={onPress}>
      <Image source={image} style={{ width: 56, height: 56 }} contentFit="contain" />
      <View style={{ flex: 1 }}>
        <T v="subheading">{title}</T>
        <T v="caption" numberOfLines={2}>{subtitle}</T>
      </View>
      <View style={s.arrowCircle}><ChevronRight size={18} color={colors.ink} strokeWidth={1.8} /></View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: PAD },
  gridCard: { width: GRID_W, height: GRID_W * 1.08, borderRadius: 20, overflow: 'hidden', backgroundColor: mock.track },
  shade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.scrimSoft },
  gridChip: { position: 'absolute', top: 10, left: 10, right: 10, flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  gridFoot: { position: 'absolute', left: 12, right: 12, bottom: 12 },
  editorial: { marginHorizontal: PAD, height: WIDE_W * 1.05, borderRadius: 28, overflow: 'hidden', padding: 20, backgroundColor: colors.carbon },
  kicker: { textTransform: 'uppercase', letterSpacing: 0.6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  glassChip: { borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glass, paddingHorizontal: 10, paddingVertical: 5 },
  lineChip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, borderColor: mock.line, paddingHorizontal: 10, paddingVertical: 5 },
  complexImage: { width: '100%', aspectRatio: 1.45, borderRadius: 20, backgroundColor: mock.track },
  complexFoot: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  board: { marginHorizontal: PAD, height: 180, borderRadius: 24, overflow: 'hidden', padding: 18, backgroundColor: colors.carbon },
  boardArrow: { width: 20, height: 20, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glass, alignItems: 'center', justifyContent: 'center' },
  deals: { marginHorizontal: PAD, borderRadius: 28, backgroundColor: colors.paper, paddingHorizontal: 18, paddingTop: 20, paddingBottom: 8 },
  dealRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  dealDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: mock.line },
  dealThumb: { width: 56, height: 56, borderRadius: 14, backgroundColor: mock.track },
  strike: { textDecorationLine: 'line-through' },
  discount: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 1 },
  featureRow: { marginHorizontal: PAD, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 24, backgroundColor: colors.paper, padding: 14 },
  arrowCircle: { width: 34, height: 34, borderRadius: 17, borderWidth: StyleSheet.hairlineWidth, borderColor: mock.line, alignItems: 'center', justifyContent: 'center' },
});
