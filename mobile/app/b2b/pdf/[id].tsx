import { useQuery } from '@tanstack/react-query';
import * as FileSystem from 'expo-file-system/legacy';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';

import { API_URL, get } from '@/api/client';
import { Button, Checkbox, Header, Loader, Screen, T, toast } from '@/components/ui';
import { useSession } from '@/stores/session';
import { colors, radius } from '@/theme/tokens';

const FIELDS = [['price', 'Цена'], ['address', 'Адрес'], ['params', 'Параметры'], ['description', 'Описание'], ['contacts', 'Мои контакты']];

/** R-11: генерация PDF-презентации (на backend, без внутренних полей) и шаринг. */
export default function Pdf() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = useQuery({ queryKey: ['crm-property', id], queryFn: () => get(`/properties/${id}/`) });
  const [fields, setFields] = useState(FIELDS.map((f) => f[0]));
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  if (p.isLoading) return <Loader />;
  const media = p.data.media.filter((m: any) => m.kind === 'photo');
  const make = async () => {
    setBusy(true);
    try {
      const s = useSession.getState();
      const res = await fetch(`${API_URL}/api/v1/crm/pdf/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.access}`, 'X-Workspace-Id': s.cabinet.workspaceId || '' },
        body: JSON.stringify({ property_id: id, fields, photos: photos.length ? photos : undefined }),
      });
      if (!res.ok) throw new Error('Не удалось сформировать PDF');
      const blob = await res.blob();
      const b64: string = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onloadend = () => resolve(String(r.result).split(',')[1]);
        r.onerror = reject;
        r.readAsDataURL(blob);
      });
      const uri = `${FileSystem.cacheDirectory}presentation-${String(id).slice(0, 8)}.pdf`;
      await FileSystem.writeAsStringAsync(uri, b64, { encoding: FileSystem.EncodingType.Base64 });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Презентация объекта' });
    } catch (e: any) { toast(e.message); } finally { setBusy(false); }
  };
  return (
    <Screen header={<Header title="PDF-презентация" />} footer={<Button title="Сформировать и отправить" onPress={make} loading={busy} />}>
      <T v="heading" style={{ marginBottom: 8 }}>Что показать</T>
      {FIELDS.map(([k, l]) => <Checkbox key={k} checked={fields.includes(k)} onChange={(c) => setFields(c ? [...fields, k] : fields.filter((x) => x !== k))} label={l} />)}
      <T v="heading" style={{ marginTop: 24, marginBottom: 8 }}>Фото (до 2)</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {media.map((m: any) => {
          const sel = photos.includes(m.id);
          return (
            <Pressable key={m.id} onPress={() => setPhotos(sel ? photos.filter((x) => x !== m.id) : [...photos, m.id].slice(-2))} style={{ width: '31.5%', aspectRatio: 1, borderRadius: radius.card, overflow: 'hidden', borderWidth: 2, borderColor: sel ? colors.ember : 'transparent' }}>
              <Image source={{ uri: m.url }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
            </Pressable>
          );
        })}
      </View>
      <T v="caption" style={{ marginTop: 16 }}>Собственник, комиссия и заметки в PDF не попадают.</T>
    </Screen>
  );
}
