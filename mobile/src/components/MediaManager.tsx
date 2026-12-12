import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Camera, Image as ImageIcon, Star, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { del, patch, uploadMedia } from '@/api/client';
import { colors, radius } from '@/theme/tokens';

import { Button, T, toast } from './ui';
import { Pressable } from './Pressable';

export type MediaItem = { id: string; kind: string; url: string | null; poster_url?: string | null; is_cover: boolean; status: string };

/** Загрузка фото/видео объекта: выбор, сжатие, presign → upload → complete, обложка, удаление. */
export function MediaManager({ propertyId, media, onChanged, max = 30 }: {
  propertyId: string; media: MediaItem[]; onChanged: () => void; max?: number;
}) {
  const [uploading, setUploading] = useState(0);

  const pick = async (camera: boolean) => {
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      toast('Нет доступа к ' + (camera ? 'камере' : 'галерее'));
      return;
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images', 'videos'], quality: 0.8, allowsMultipleSelection: !camera, selectionLimit: max - media.length, videoMaxDuration: 60 };
    const r = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (r.canceled) return;
    setUploading(r.assets.length);
    for (const a of r.assets) {
      try {
        await uploadMedia(a, a.type === 'video' ? 'video' : 'photo', propertyId);
      } catch (e: any) {
        toast(`Не удалось загрузить: ${e.message}`, 'Повторить', () => pick(camera));
      }
      setUploading((x) => x - 1);
    }
    onChanged();
  };

  const remove = async (id: string) => {
    await del(`/media/${id}/`, undefined, { b2c: true });
    onChanged();
  };
  const cover = async (id: string) => {
    await patch(`/media/${id}/`, { is_cover: true }, { b2c: true });
    onChanged();
  };
  const asPlan = async (m: MediaItem) => {
    await patch(`/media/${m.id}/`, { kind: m.kind === 'plan' ? 'photo' : 'plan' }, { b2c: true });
    onChanged();
  };

  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Button title="Из галереи" variant="secondary" style={{ flex: 1 }} icon={<ImageIcon size={20} color={colors.ink} strokeWidth={1.5} />} onPress={() => pick(false)} />
        <Button title="Снять" variant="secondary" style={{ flex: 1 }} icon={<Camera size={20} color={colors.ink} strokeWidth={1.5} />} onPress={() => pick(true)} />
      </View>
      {uploading > 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12 }}>
          <ActivityIndicator color={colors.ember} />
          <T v="bodySm" style={{ marginLeft: 8 }}>Загружаем: осталось {uploading}</T>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
        {media.map((m) => (
          <View key={m.id} style={{ width: '31.5%', aspectRatio: 1, borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.fog }}>
            <Image source={{ uri: m.kind === 'video' ? m.poster_url || undefined : m.url || undefined }} style={{ width: '100%', height: '100%' }} contentFit={m.kind === 'plan' ? 'contain' : 'cover'} />
            {m.is_cover ? <View style={{ position: 'absolute', top: 6, left: 6, backgroundColor: colors.carbon, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 }}><T v="micro" color={colors.paper}>ОБЛОЖКА</T></View> : null}
            {m.kind !== 'photo' ? <View style={{ position: 'absolute', bottom: 6, left: 6, backgroundColor: colors.paper, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 }}><T v="micro" color={colors.ink}>{m.kind === 'plan' ? 'ПЛАН' : 'ВИДЕО'}</T></View> : null}
            <View style={{ position: 'absolute', top: 4, right: 4, gap: 4 }}>
              <Pressable onPress={() => remove(m.id)} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.glass, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Удалить">
                <Trash2 size={14} color={colors.danger} />
              </Pressable>
              {!m.is_cover && m.kind === 'photo' ? (
                <Pressable onPress={() => cover(m.id)} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.glass, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Сделать обложкой">
                  <Star size={14} color={colors.ink} />
                </Pressable>
              ) : null}
            </View>
            {m.kind !== 'video' ? (
              <Pressable onPress={() => asPlan(m)} style={{ position: 'absolute', bottom: 4, right: 4 }} hitSlop={6}>
                <T v="micro" color={colors.paper} style={{ backgroundColor: colors.carbon, paddingHorizontal: 4, borderRadius: 4 }}>{m.kind === 'plan' ? 'ФОТО' : 'В ПЛАН'}</T>
              </Pressable>
            ) : null}
          </View>
        ))}
      </View>
      <T v="caption" style={{ marginTop: 8 }}>{media.length} из {max}. Первое фото — обложка. Видео до 60 секунд.</T>
    </View>
  );
}
