import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams } from 'expo-router';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, View } from 'react-native';

import { del, get, patch, post, uploadMedia } from '@/api/client';
import { ArtEmpty, Panel } from '@/components/MockKit';
import { Button, Chip, Header, Input, Screen, Sheet, T, Tag, toast } from '@/components/ui';
import { colors, radius } from '@/theme/tokens';

const ST: Record<string, [string, any]> = { PENDING: ['На модерации', 'warning'], PUBLISHED: ['Опубликован', 'success'], REJECTED: ['Отклонён', 'danger'], HIDDEN: ['Скрыт', 'neutral'] };

/** R-10: загрузка Reels (видео до 60 с) с привязкой к объявлению; проходит модерацию. */
export default function MyReels() {
  const { listing } = useLocalSearchParams<{ listing?: string }>();
  const reels = useQuery({ queryKey: ['my-reels'], queryFn: () => get('/reels/mine/') });
  const props = useQuery({ queryKey: ['crm-properties', 'published'], queryFn: () => get('/properties/', { cabinet: 'b2b', publication: 'PUBLISHED', page_size: 50 }) });
  const [open, setOpen] = useState(!!listing);
  const qc = useQueryClient();
  const [editing, setEditing] = useState<string | null>(null);
  const [asset, setAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [caption, setCaption] = useState('');
  const [target, setTarget] = useState<string | null>(listing || null);
  const uploading = useRef(false);
  const [phase, setPhase] = useState<'upload' | 'processing' | 'publishing' | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  const refresh = () => {
    for (const key of ['my-reels', 'reels', 'home', 'pro']) void qc.invalidateQueries({ queryKey: [key] });
  };
  const remove = (id: string) => Alert.alert('Удалить рилс?', 'Рилс исчезнет из ленты.', [
    { text: 'Отмена', style: 'cancel' },
    { text: 'Удалить', style: 'destructive', onPress: async () => {
      try {
        await del(`/reels/mine/${id}/`);
        refresh();
        toast('Рилс удалён');
      } catch (e: any) { toast(e.message); }
    } },
  ]);
  const edit = (reel: { id: string; caption: string }) => {
    setEditing(reel.id);
    setCaption(reel.caption);
    setOpen(true);
  };
  const saveEdit = async () => {
    if (!editing || uploading.current) return;
    uploading.current = true;
    Keyboard.dismiss();
    setPhase('publishing');
    try {
      await patch(`/reels/mine/${editing}/`, { caption });
      setOpen(false);
      refresh();
      toast('Изменения сохранены');
    } catch (e: any) { toast(e.message); } finally {
      uploading.current = false;
      setPhase(null);
    }
  };

  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos', 'images'], videoMaxDuration: 60, quality: 0.8 });
    if (!r.canceled) setAsset(r.assets[0]);
  };
  const upload = async () => {
    if (!asset || uploading.current) return;
    if (asset.duration && asset.duration > 61000) return toast('Видео длиннее 60 секунд');
    uploading.current = true;
    Keyboard.dismiss();
    setProgress(null);
    setPhase('upload');
    try {
      const m = await uploadMedia(asset, asset.type === 'video' ? 'video' : 'photo', undefined, (fraction) => {
        if (fraction === 1) setPhase('processing');
        setProgress((previous) => Math.max(previous ?? 0, Math.round(fraction * 100)));
      });
      setPhase('publishing');
      await post('/reels/mine/', { media_id: m.id, listing_id: target, caption });
      toast('Reels отправлен на модерацию');
      setOpen(false); setAsset(null); setCaption('');
      refresh();
    } catch (e: any) { toast(e.message); } finally { uploading.current = false; setPhase(null); }
  };
  return (
    <Screen header={<Header title="Мои Reels" />} contentStyle={{ paddingHorizontal: 20 }} footer={<Button title="Загрузить Reels" onPress={() => { setEditing(null); setCaption(""); setAsset(null); setTarget(listing || null); setOpen(true); }} />}>
      {!(reels.data || []).length ? <ArtEmpty art="studio" title="Пока нет Reels" text="Короткие видео объектов получают в 3 раза больше просмотров" /> : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {reels.data.map((r: any) => (
            <Panel key={r.id} style={{ width: '48.4%', padding: 6 }}>
              <Image source={{ uri: r.poster_url }} style={{ width: '100%', aspectRatio: 9 / 16, borderRadius: 12, backgroundColor: colors.carbon }} contentFit="cover" />
              <View style={{ padding: 6 }}>
                <View style={{ marginBottom: 4 }}><Tag label={ST[r.status][0]} tone={ST[r.status][1]} /></View>
                <T v="caption" color={colors.ink} numberOfLines={2}>{r.caption}</T>
                <T v="caption" color={colors.muted}>{r.views} просмотров</T>
                <Button small title="Изменить" variant="ghost" onPress={() => edit(r)} />
                <Button small title="Удалить" variant="destructive" onPress={() => remove(r.id)} />
              </View>
            </Panel>
          ))}
        </View>
      )}
      <Sheet visible={open} dismissible={!phase} onClose={() => { if (!uploading.current) setOpen(false); }}
        title={editing ? 'Редактирование рилса' : phase ? 'Загрузка Reels' : 'Новый Reels'}>
        {phase ? (
          <View style={{ gap: 12, paddingBottom: 12 }}>
            <T v="bodySm" accessibilityLiveRegion="polite">
              {phase === 'publishing' ? (editing ? 'Сохраняем изменения…' : 'Отправляем на модерацию…') : phase === 'processing' ? 'Обрабатываем файл…' : 'Загружаем файл…'}
            </T>
            {phase === 'upload' && progress !== null ? (
              <View accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: progress }}>
                <View style={{ height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.warmTile }}>
                  <View style={{ width: `${progress}%`, height: 8, backgroundColor: colors.ember }} />
                </View>
                <T v="caption" style={{ marginTop: 6 }}>{progress}%</T>
              </View>
            ) : <ActivityIndicator color={colors.ember} />}
          </View>
        ) : editing ? (
          <>
            <Input label="Подпись" value={caption} onChangeText={setCaption} maxLength={300} />
            <Button title="Сохранить" onPress={saveEdit} />
          </>
        ) : <>
        <Button title={asset ? 'Выбрать другое видео' : 'Выбрать видео'} variant="secondary" onPress={pick} />
        {asset ? <Image source={{ uri: asset.uri }} style={{ width: 120, height: 200, borderRadius: radius.card, marginTop: 12, backgroundColor: colors.carbon }} /> : null}
        <View style={{ height: 12 }} />
        <Input label="Подпись" value={caption} onChangeText={setCaption} maxLength={300} />
        <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8 }}>Объявление</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          {(props.data?.results || []).map((p: any) => <Chip key={p.id} label={(p.title || p.address).slice(0, 24)} selected={target === p.listing?.id} onPress={() => setTarget(p.listing?.id)} />)}
        </View>
        <Button title="Отправить на модерацию" onPress={upload} disabled={!asset} />
        </>}
      </Sheet>
    </Screen>
  );
}
