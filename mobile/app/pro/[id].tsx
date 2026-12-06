import { useQuery } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { useLocalSearchParams } from 'expo-router';
import { Star, BadgeCheck, Heart } from 'lucide-react-native';
import React, { useState } from 'react';
import { Dimensions, View } from 'react-native';

import { del, get, post } from '@/api/client';
import { ComplaintSheet } from '@/components/ListingSheets';
import { ListingCard } from '@/components/ListingCard';
import { Avatar, Button, Header, IconButton, Loader, Screen, T, Tag, toast } from '@/components/ui';
import { date } from '@/lib/format';
import { useSession } from '@/stores/session';
import { colors, radius } from '@/theme/tokens';

const W = Dimensions.get('window').width;
const SPEC: Record<string, string> = { SALE: 'Продажа', RENT: 'Аренда', NEW_BUILDING: 'Новостройки', COMMERCIAL: 'Коммерция' };

/** C-41: публичный профиль специалиста / агентства / застройщика. */
export default function ProProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { requireAuth } = useSession();
  const q = useQuery({ queryKey: ['pro', id], queryFn: () => get(`/catalog/pros/${id}/`) });
  const [fav, setFav] = useState<boolean | null>(null);
  const [complaint, setComplaint] = useState(false);
  if (q.isLoading) return <Loader />;
  const p = q.data;
  const isFav = fav ?? p.is_favorite;
  const toggleFav = () => requireAuth(async () => {
    setFav(!isFav);
    try {
      if (isFav) await del('/me/favorites/', { pro_id: p.id }, { b2c: true });
      else await post('/me/favorites/', { pro_id: p.id }, { b2c: true });
    } catch (e: any) { setFav(isFav); toast(e.message); }
  });
  return (
    <Screen
      header={<Header right={<IconButton label="В избранное" onPress={toggleFav}><Heart color={isFav ? colors.ember : colors.ink} fill={isFav ? colors.ember : 'transparent'} size={22} /></IconButton>} />}
      footer={
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {p.whatsapp ? <Button title="WhatsApp" variant="secondary" style={{ flex: 1 }} onPress={() => requireAuth(() => Linking.openURL(`https://wa.me/${p.whatsapp.replace(/\D/g, '')}`))} /> : null}
          <Button title="Позвонить" style={{ flex: 1 }} onPress={() => requireAuth(() => Linking.openURL(`tel:${p.phone}`), 'Войдите, чтобы позвонить')} />
        </View>
      }
    >
      <View style={{ alignItems: 'center' }}>
        <Avatar name={p.name} initials={p.initials} uri={p.photo} size={96} />
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12 }}>
          <T v="title">{p.name}</T>
          <BadgeCheck color={colors.ember} size={22} style={{ marginLeft: 6 }} />
        </View>
        <T v="body" color={colors.graphite}>{p.type_label}{p.organization ? ` · ${p.organization}` : ''}</T>
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 24 }}>
        {[[String(p.rating), `${p.reviews_count} отзывов`], [String(p.experience_years), 'лет опыта'], [String(p.listings_count), 'объектов']].map(([v, l], index) => (
          <View key={l} style={{ flex: 1, backgroundColor: colors.fog, borderRadius: radius.card, padding: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              {index === 0 ? <Star size={17} color={colors.ember} /> : null}
              <T v="heading">{v}</T>
            </View>
            <T v="caption">{l}</T>
          </View>
        ))}
      </View>
      {p.about ? <T v="body" style={{ marginTop: 20 }}>{p.about}</T> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
        {p.specializations.map((s: string) => <Tag key={s} label={SPEC[s] || s} />)}
        {p.districts.map((d: string) => <Tag key={d} label={`${d} р-н`} />)}
      </View>
      <T v="caption" style={{ marginTop: 12 }}>На Кирпичах с {date(p.since, true)}</T>
      <T v="title" style={{ marginTop: 32, marginBottom: 16 }}>Объекты · {p.listings_count}</T>
      <View style={{ gap: 24 }}>{p.listings.map((l: any) => <ListingCard key={l.id} item={l} width={W - 32} />)}</View>
      <Button title="Пожаловаться на профиль" variant="ghost" onPress={() => requireAuth(() => setComplaint(true))} style={{ alignSelf: 'flex-start', marginTop: 16 }} />
      <ComplaintSheet visible={complaint} onClose={() => setComplaint(false)} targetType="profile" targetId={p.id} />
    </Screen>
  );
}
