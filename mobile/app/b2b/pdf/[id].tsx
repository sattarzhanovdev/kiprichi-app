import { useQuery } from '@tanstack/react-query';
import * as FileSystem from 'expo-file-system/legacy';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { Eye, Send } from 'lucide-react-native';
import React, { useState } from 'react';
import { ActivityIndicator, Dimensions, StyleSheet, View } from 'react-native';

import { get, post } from '@/api/client';
import { ArtTile, BlockTitle, Panel } from '@/components/MockKit';
import { Button, Header, Loader, Screen, T, toast, Toggle } from '@/components/ui';
import { colors } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

const FIELDS: [string, string, string][] = [
  ['price', 'Цена', 'И цена за м²'],
  ['address', 'Адрес', 'Район и улица, без номера дома если скрыт'],
  ['params', 'Параметры', 'Площадь, этаж, ремонт и другие'],
  ['description', 'Описание', 'Текст из карточки объекта'],
  ['contacts', 'Мои контакты', 'Имя, телефон и мессенджеры'],
];
const MAX_PHOTOS = 7;
const PAGE_RATIO = 841.89 / 595.28;
const PAGE_W = Dimensions.get('window').width - 40;

type Preview = { pages: string[]; pdf: string; filename: string };

/** R-11: PDF-презентация — настройка → обязательный предпросмотр → отправка ровно того файла, что показан. */
export default function Pdf() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = useQuery({ queryKey: ['crm-property', id], queryFn: () => get(`/properties/${id}/`) });
  const [fields, setFields] = useState(FIELDS.map((f) => f[0]));
  const [photos, setPhotos] = useState<string[] | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [building, setBuilding] = useState(false);
  const [sending, setSending] = useState(false);
  if (p.isLoading) return <Loader />;
  const media = (p.data?.media || []).filter((m: any) => m.kind === 'photo');
  const chosen = photos ?? media.slice(0, MAX_PHOTOS).map((m: any) => m.id);

  const togglePhoto = (mid: string) => {
    const list = chosen.includes(mid) ? chosen.filter((x: string) => x !== mid) : [...chosen, mid];
    if (list.length > MAX_PHOTOS) return toast(`Не больше ${MAX_PHOTOS} фото`);
    setPhotos(list);
  };

  const build = async () => {
    setBuilding(true);
    try {
      const r = await post<Preview>('/crm/pdf/', { property_id: id, fields, photos: chosen, preview: true }, { timeout: 60000 });
      setPreview(r);
    } catch (e: any) { toast(e.message || 'Не удалось собрать презентацию'); } finally { setBuilding(false); }
  };

  const send = async () => {
    if (!preview) return;
    setSending(true);
    try {
      const uri = `${FileSystem.cacheDirectory}${preview.filename}`;
      await FileSystem.writeAsStringAsync(uri, preview.pdf, { encoding: FileSystem.EncodingType.Base64 });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Презентация объекта' });
      post('/crm/pdf/sent/', {}).catch(() => undefined);
    } catch (e: any) { toast(e.message || 'Не удалось отправить'); } finally { setSending(false); }
  };

  if (preview) {
    const n = preview.pages.length;
    return (
      <Screen
        header={<Header title="Предпросмотр" subtitle={`Шаг 2 из 2 · ${n} ${n === 1 ? 'страница' : n < 5 ? 'страницы' : 'страниц'}`} onBack={() => setPreview(null)} />}
        contentStyle={{ paddingHorizontal: 20 }}
        footer={
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Button title="Изменить" variant="secondary" style={{ flex: 1 }} onPress={() => setPreview(null)} />
            <Button title="Отправить" icon={<Send color={colors.paper} size={18} strokeWidth={1.8} />} style={{ flex: 1.4 }} loading={sending} onPress={send} />
          </View>
        }
      >
        <T v="bodySm" color={colors.muted} style={{ marginBottom: 14 }}>Так клиент увидит презентацию. Отправится ровно этот файл.</T>
        {preview.pages.map((uri, i) => (
          <View key={i} style={{ marginBottom: 18 }}>
            <View style={st.page}>
              <Image source={{ uri }} style={{ width: PAGE_W, height: PAGE_W * PAGE_RATIO }} contentFit="cover" />
            </View>
            <T v="caption" center color={colors.muted} style={{ marginTop: 8 }}>Страница {i + 1} из {n}</T>
          </View>
        ))}
      </Screen>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <Screen
        header={<Header title="PDF-презентация" subtitle="Шаг 1 из 2 · Настройка" />}
        contentStyle={{ paddingHorizontal: 20 }}
        footer={<Button title="Посмотреть презентацию" icon={<Eye color={colors.paper} size={19} strokeWidth={1.8} />} disabled={building} onPress={build} />}
      >
        <Panel style={st.hero}>
          <ArtTile name="plans" size={64} />
          <View style={{ flex: 1 }}>
            <T v="body" weight={600} color={colors.ink}>Презентация для клиента</T>
            <T v="caption" color={colors.muted}>Обложка, параметры, фото и ваши контакты. Собственник, комиссия и заметки не попадут в файл.</T>
          </View>
        </Panel>

        <BlockTitle title="Что показать" />
        <Panel style={{ paddingHorizontal: 14, paddingVertical: 2 }}>
          {FIELDS.map(([k, label, hint], i) => {
            const on = fields.includes(k);
            return (
              <Pressable key={k} onPress={() => setFields(on ? fields.filter((x) => x !== k) : [...fields, k])} style={[st.row, i > 0 && st.divided]}>
                <View style={{ flex: 1 }}>
                  <T v="body" weight={500} color={colors.ink}>{label}</T>
                  <T v="caption" color={colors.muted}>{hint}</T>
                </View>
                <Toggle value={on} onChange={(v) => setFields(v ? [...fields, k] : fields.filter((x) => x !== k))} />
              </Pressable>
            );
          })}
        </Panel>

        <BlockTitle title="Фото" caption={media.length ? `Выбрано ${chosen.length} из ${Math.min(media.length, MAX_PHOTOS)} · первое станет обложкой` : undefined} />
        {media.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {media.map((m: any) => {
              const pos = chosen.indexOf(m.id);
              const sel = pos >= 0;
              return (
                <Pressable key={m.id} onPress={() => togglePhoto(m.id)} style={[st.photo, sel && st.photoOn]}>
                  <Image source={{ uri: m.url }} style={{ width: '100%', height: '100%', opacity: sel ? 1 : 0.55 }} contentFit="cover" />
                  <View style={[st.badge, sel && st.badgeOn]}>
                    {sel ? <T v="micro" weight={600} color={colors.paper}>{String(pos + 1)}</T> : null}
                  </View>
                  {pos === 0 ? <View style={st.cover}><T v="micro" weight={600} color={colors.ink}>Обложка</T></View> : null}
                </Pressable>
              );
            })}
          </View>
        ) : (
          <Panel style={st.hero}>
            <ArtTile name="studio" size={48} />
            <T v="caption" color={colors.muted} style={{ flex: 1 }}>У объекта нет фото — обложка будет нейтральной. Добавьте фото в редактировании, чтобы презентация смотрелась живее.</T>
          </Panel>
        )}
      </Screen>
      {building ? (
        <View style={st.overlay}>
          <View style={st.overlayCard}>
            <ArtTile name="plans" size={72} />
            <T v="heading" center style={{ marginTop: 14 }}>Собираем презентацию</T>
            <T v="caption" center color={colors.muted} style={{ marginTop: 4 }}>Вёрстка страниц занимает пару секунд</T>
            <ActivityIndicator color={colors.ember} style={{ marginTop: 14 }} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  photo: { width: '31.6%', aspectRatio: 1, borderRadius: 14, overflow: 'hidden', borderWidth: 2, borderColor: 'transparent', backgroundColor: colors.warmTile },
  photoOn: { borderColor: colors.ember },
  badge: { position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.paper,
    backgroundColor: 'rgba(0,0,0,0.25)', alignItems: 'center', justifyContent: 'center' },
  badgeOn: { backgroundColor: colors.ember },
  cover: { position: 'absolute', left: 6, bottom: 6, backgroundColor: colors.paper, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  page: { borderRadius: 10, overflow: 'hidden', backgroundColor: colors.paper,
    shadowColor: '#5B4A36', shadowOpacity: 0.14, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(244,241,236,0.86)', alignItems: 'center', justifyContent: 'center' },
  overlayCard: { alignItems: 'center', padding: 28, borderRadius: 24, backgroundColor: colors.paper, width: 260,
    shadowColor: '#5B4A36', shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
});
