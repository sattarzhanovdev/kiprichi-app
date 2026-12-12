import { useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';

import { api } from '@/api/client';
import { Avatar, Button, Header, Input, Screen, T, toast } from '@/components/ui';
import { formatPhone } from '@/lib/format';
import { useMe } from '@/lib/hooks';
import { colors } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

/** P-02: редактирование профиля (имя, email, аватар). Телефон меняется через OTP — по обращению в поддержку. */
export default function EditProfile() {
  const router = useRouter();
  const qc = useQueryClient();
  const me = useMe();
  const [name, setName] = useState(me.data?.name || '');
  const [email, setEmail] = useState(me.data?.email || '');
  const [avatar, setAvatar] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [loading, setLoading] = useState(false);

  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (!r.canceled) setAvatar(r.assets[0]);
  };
  const save = async () => {
    setLoading(true);
    try {
      const form = new FormData();
      form.append('name', name);
      form.append('email', email);
      if (avatar) form.append('avatar', { uri: avatar.uri, name: 'avatar.jpg', type: avatar.mimeType || 'image/jpeg' } as any);
      await api.patch('/me/', form, { headers: { 'Content-Type': 'multipart/form-data' }, b2c: true } as any);
      qc.invalidateQueries({ queryKey: ['me'] });
      toast('Профиль сохранён');
      router.back();
    } catch (e: any) { toast(e.message); } finally { setLoading(false); }
  };
  return (
    <Screen header={<Header title="Профиль" />} footer={<Button title="Сохранить" onPress={save} loading={loading} disabled={name.trim().length < 2} />}>
      <Pressable onPress={pick} style={{ alignItems: 'center', marginBottom: 24 }}>
        <Avatar name={name} uri={avatar?.uri || me.data?.avatar_url} size={96} />
        <T v="bodySm" weight={500} color={colors.ink} style={{ marginTop: 8 }}>Изменить фото</T>
      </Pressable>
      <Input label="Имя" value={name} onChangeText={setName} />
      <Input label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
      <Input label="Телефон" value={formatPhone(me.data?.phone)} editable={false} hint="Чтобы сменить номер, напишите в поддержку" />
    </Screen>
  );
}
