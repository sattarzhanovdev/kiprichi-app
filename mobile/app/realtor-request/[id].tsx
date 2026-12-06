import { useQuery } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowUpRight, BadgeCheck, CircleCheck, MapPin, Star } from 'lucide-react-native';
import React, { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { get, post } from '@/api/client';
import { Avatar, Button, EmptyState, ErrorState, Header, Loader, Screen, T, Tag, toast } from '@/components/ui';
import { plural, STAGES } from '@/lib/format';
import { colors } from '@/theme/tokens';

type MatchedRealtor = {
  id: string;
  name: string;
  initials: string;
  photo: string | null;
  type_label: string;
  organization: string | null;
  rating: number;
  reviews_count: number;
  experience_years: number;
  listings_count: number;
  districts: string[];
};

function RealtorCard({ pro, loading, disabled, onProfile, onChoose }: {
  pro: MatchedRealtor;
  loading: boolean;
  disabled: boolean;
  onProfile: () => void;
  onChoose: () => void;
}) {
  const stats = [
    { value: pro.reviews_count ? pro.rating.toFixed(1).replace('.', ',') : '—', label: `${pro.reviews_count} ${plural(pro.reviews_count, ['отзыв', 'отзыва', 'отзывов'])}` },
    { value: String(pro.experience_years), label: plural(pro.experience_years, ['год опыта', 'года опыта', 'лет опыта']) },
    { value: String(pro.listings_count), label: plural(pro.listings_count, ['объект', 'объекта', 'объектов']) },
  ];

  return (
    <View style={styles.card}>
      <View style={styles.identity}>
        <Avatar name={pro.name} initials={pro.initials} uri={pro.photo} size={54} />
        <View style={styles.identityText}>
          <View style={styles.nameRow}>
            <T v="subheading" weight={600} numberOfLines={2} style={{ flexShrink: 1 }}>{pro.name}</T>
            <BadgeCheck size={17} color={colors.emberPressed} accessibilityLabel="Подтверждённый профиль" />
          </View>
          <T v="bodySm" numberOfLines={2}>{pro.type_label}{pro.organization ? ` · ${pro.organization}` : ''}</T>
        </View>
      </View>
      <View style={styles.stats}>
        {stats.map(({ value, label }, index) => (
          <View key={index} style={[styles.stat, index > 0 && styles.statDivider]}>
            <View style={styles.nameRow}>
              {index === 0 ? <Star size={13} color={colors.emberPressed} fill={colors.ember} /> : null}
              <T v="body" weight={600}>{value}</T>
            </View>
            <T v="caption" center>{label}</T>
          </View>
        ))}
      </View>
      {pro.districts.length > 0 ? (
        <View style={styles.districts}>
          <MapPin size={15} color={colors.graphite} />
          <T v="caption" style={{ flex: 1 }} numberOfLines={2}>{pro.districts.join(', ')}</T>
        </View>
      ) : null}
      <View style={styles.actions}>
        <Button title="Профиль" variant="secondary" small style={styles.action} onPress={onProfile}
          icon={<ArrowUpRight size={15} color={colors.ink} />} />
        <Button title="Выбрать" small style={styles.action} onPress={onChoose} loading={loading} disabled={disabled} />
      </View>
    </View>
  );
}

/** C-42 (подобранные специалисты) и C-43 (запрос отправлен / статус). */
export default function RequestDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const req = useQuery({ queryKey: ['rr', id], queryFn: () => get(`/realtor-requests/${id}/`, undefined, { b2c: true }) });
  const [changing, setChanging] = useState(false);
  const matches = useQuery({ queryKey: ['rr-matches', id], queryFn: () => get<MatchedRealtor[]>(`/realtor-requests/${id}/matches/`, undefined, { b2c: true }), enabled: req.data?.status === 'OPEN' || changing });
  const [busy, setBusy] = useState<string | null>(null);
  if (req.isLoading) return <Loader />;
  if (req.error || !req.data) return <Screen header={<Header />}><ErrorState error={req.error} onRetry={req.refetch} /></Screen>;
  const r = req.data;

  const choose = async (pro: MatchedRealtor) => {
    if (busy) return;
    setBusy(pro.id);
    try {
      await post(`/realtor-requests/${id}/choose/`, { pro_id: pro.id }, { b2c: true });
      await req.refetch();
      setChanging(false);
    } catch (e: any) { toast(e.message); } finally { setBusy(null); }
  };
  const cancel = () => Alert.alert('Отменить запрос?', 'Специалист больше не получит ваш контакт', [
    { text: 'Нет', style: 'cancel' },
    { text: 'Отменить', style: 'destructive', onPress: async () => { await post(`/realtor-requests/${id}/cancel/`, {}, { b2c: true }); router.replace('/(tabs)'); } },
  ]);

  if (r.status === 'CHOSEN' && !changing) {
    const c = r.chosen;
    return (
      <Screen header={<Header title="Запрос отправлен" />} footer={
        <View style={{ gap: 8 }}>
          {c.conversation_id ? <Button title="Чат с риелтором" onPress={() => router.push(`/messages/${c.conversation_id}`)} /> : null}
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {c.whatsapp ? <Button title="WhatsApp" variant="secondary" style={{ flex: 1 }} onPress={() => Linking.openURL(`https://wa.me/${c.whatsapp.replace(/\D/g, '')}`)} /> : null}
            <Button title="Позвонить" variant={c.conversation_id ? "secondary" : "primary"} style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${c.phone}`)} />
          </View>
          <Button title="Выбрать другого специалиста" variant="ghost" style={{ alignSelf: 'center' }} onPress={() => setChanging(true)} />
          <Button title="Отменить запрос" variant="ghost" style={{ alignSelf: 'center' }} onPress={cancel} />
        </View>
      }>
        <View style={{ alignItems: 'center', marginTop: 24 }}>
          <CircleCheck color={colors.success} size={74} strokeWidth={1.5} />
          <T v="title" center style={{ marginTop: 16 }}>{c.name} получил ваш запрос</T>
          <T v="body" color={colors.graphite} center style={{ marginTop: 8 }}>Специалист свяжется с вами. Вы тоже можете написать или позвонить первым.</T>
          <View style={{ marginTop: 16 }}><Tag label={`Статус: ${STAGES[c.lead_stage] || 'новый'}`} tone="ember" /></View>
        </View>
      </Screen>
    );
  }

  const list = changing ? (matches.data || []).filter((p) => p.id !== r.chosen?.id) : matches.data || [];
  return (
    <Screen contentStyle={{ paddingHorizontal: 24 }} header={<Header />} footer={<Button title="Отменить запрос" variant="secondary" onPress={cancel} />}>
      <T v="title">Подбор риелтора</T>
      <T v="bodySm" style={{ marginTop: 6 }}>Выберите специалиста — он получит ваш контакт и запрос. {changing ? 'Прежний специалист потеряет доступ.' : ''}</T>
      {matches.isLoading ? <Loader /> : matches.error ? <ErrorState error={matches.error} onRetry={matches.refetch} /> :
        list.length ? (
          <View style={styles.results}>
            {list.map((pro) => (
              <RealtorCard key={pro.id} pro={pro} loading={busy === pro.id} disabled={busy !== null}
                onProfile={() => router.push(`/pro/${pro.id}`)} onChoose={() => choose(pro)} />
            ))}
          </View>
        ) : <EmptyState title="Пока нет доступных специалистов" />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  results: { marginTop: 18, gap: 12 },
  card: {
    backgroundColor: colors.paper, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line, padding: 14, gap: 12,
  },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  identityText: { flex: 1, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  stats: { flexDirection: 'row', borderRadius: 10, backgroundColor: colors.canvas, paddingVertical: 9 },
  stat: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, gap: 1 },
  statDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.line },
  districts: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1, paddingHorizontal: 8 },
});
