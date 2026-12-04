import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams } from 'expo-router';
import { Play } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';

import { get, post, uploadMedia } from '@/api/client';
import { Button, Chip, EmptyState, Header, Input, Screen, Sheet, T, Tag, toast } from '@/components/ui';
import { colors, radius } from '@/theme/tokens';

const ST: Record<string, [string, any]> = { PENDING: ['На модерации', 'warning'], PUBLISHED: ['Опубликован', 'success'], REJECTED: ['Отклонён', 'danger'], HIDDEN: ['Скрыт', 'neutral'] };

/** R-10: загрузка Reels (видео до 60 с) с привязкой к объявлению; проходит модерацию. */
export default function MyReels() {
  const { listing } = useLocalSearchParams<{ listing?: string }>();
  const reels = useQuery({ queryKey: ['my-reels'], queryFn: () => get('/reels/mine/') });
  const props = useQuery({ queryKey: ['crm-properties', 'published'], queryFn: () => get('/properties/', { cabinet: 'b2b', publication: 'PUBLISHED', page_size: 50 }) });
  const [open, setOpen] = useState(!!listing);
  const [asset, setAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [caption, setCaption] = useState('');
  const [target, setTarget] = useState<string | null>(listing || null);
  const [busy, setBusy] = useState(false);

  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos', 'images'], videoMaxDuration: 60, quality: 0.8 });
    if (!r.canceled) setAsset(r.assets[0]);
  };
  const upload = async () => {
    if (!asset) return;
    if (asset.duration && asset.duration > 61000) return toast('Видео длиннее 60 секунд');
    setBusy(true);
    try {
      const m = await uploadMedia(asset, asset.type === 'video' ? 'video' : 'photo');
      await post('/reels/mine/', { media_id: m.id, listing_id: target, caption });
      toast('Reels отправлен на модерацию');
      setOpen(false); setAsset(null); setCaption('');
      reels.refetch();
    } catch (e: any) { toast(e.message); } finally { setBusy(false); }
  };
  return (
    <Screen header={<Header title="Мои Reels" />} footer={<Button title="Загрузить Reels" onPress={() => setOpen(true)} />}>
      {!(reels.data || []).length ? <EmptyState icon={<Play color={colors.steel} size={48} strokeWidth={1.5} />} title="Пока нет Reels" text="Короткие видео объектов получают в 3 раза больше просмотров" /> : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {reels.data.map((r: any) => (
            <View key={r.id} style={{ width: '48.5%' }}>
              <Image source={{ uri: r.poster_url }} style={{ width: '100%', aspectRatio: 9 / 16, borderRadius: radius.card, backgroundColor: colors.carbon }} contentFit="cover" />
              <View style={{ marginTop: 6 }}><Tag label={ST[r.status][0]} tone={ST[r.status][1]} /></View>
              <T v="caption" numberOfLines={2}>{r.caption}</T>
              <T v="caption">{r.views} просмотров</T>
            </View>
          ))}
        </View>
      )}
      <Sheet visible={open} onClose={() => setOpen(false)} title="Новый Reels">
        <Button title={asset ? 'Выбрать другое видео' : 'Выбрать видео'} variant="secondary" onPress={pick} />
        {asset ? <Image source={{ uri: asset.uri }} style={{ width: 120, height: 200, borderRadius: radius.card, marginTop: 12, backgroundColor: colors.carbon }} /> : null}
        <View style={{ height: 12 }} />
        <Input label="Подпись" value={caption} onChangeText={setCaption} maxLength={300} />
        <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8 }}>Объявление</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          {(props.data?.results || []).map((p: any) => <Chip key={p.id} label={(p.title || p.address).slice(0, 24)} selected={target === p.listing?.id} onPress={() => setTarget(p.listing?.id)} />)}
        </View>
        <Button title="Отправить на модерацию" onPress={upload} loading={busy} disabled={!asset} />
      </Sheet>
    </Screen>
  );
}
