import * as Linking from 'expo-linking';
import { Phone } from 'lucide-react-native';
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { post } from '@/api/client';
import { track } from '@/lib/analytics';
import { formatPhone } from '@/lib/format';
import { useDict } from '@/lib/hooks';
import { colors } from '@/theme/tokens';

import { Avatar, Button, Checkbox, Input, Radio, Sheet, T, toast } from './ui';

/** C-12: связаться с автором. Клик ≠ лид: лид создаётся только при согласии. */
export function ContactSheet({ listing, mode, onClose }: { listing: any; mode: null | 'call' | 'message'; onClose: () => void }) {
  const [consent, setConsent] = useState(true);
  const [phone, setPhone] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const fire = async (kind: string) => {
    const r = await post(`/catalog/listings/${listing.id}/contact-events/`, { kind, consent_transfer: consent && !sent }, { b2c: true });
    if (r.lead_created) setSent(true);
    track(kind === 'reveal_phone' ? 'contact_reveal' : kind, listing.id);
    return r;
  };
  const reveal = async () => {
    try {
      const r = await fire('reveal_phone');
      setPhone(r.phone);
    } catch (e: any) {
      toast(e.message);
    }
  };
  const open = async (kind: 'call_click' | 'whatsapp_click' | 'telegram_click') => {
    try {
      const r = await fire(kind);
      const url = kind === 'call_click' ? `tel:${r.phone}` : kind === 'whatsapp_click' ? r.whatsapp_url : r.telegram_url;
      Linking.openURL(url).catch(() => toast('Не удалось открыть приложение'));
    } catch (e: any) {
      toast(e.message);
    }
  };
  React.useEffect(() => {
    if (!mode) { setPhone(null); }
  }, [mode]);
  return (
    <Sheet visible={!!mode} onClose={onClose}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 20 }}>
        <Avatar name={listing.author.name} initials={listing.author.initials} uri={listing.author.photo} size={52} />
        <View style={{ marginLeft: 12, flex: 1 }}>
          <T v="subheading" weight={600}>{listing.author.name}</T>
          <T v="bodySm">{listing.author.subtitle}</T>
        </View>
      </View>
      {mode === 'call' ? (
        phone ? (
          <Button title={`Позвонить ${formatPhone(phone)}`} icon={<Phone color={colors.paper} size={20} />} onPress={() => open('call_click')} />
        ) : (
          <Button title="Показать номер" onPress={reveal} />
        )
      ) : null}
      {listing.channels.includes('whatsapp') ? <Button title="WhatsApp" variant="secondary" style={{ marginTop: 12 }} onPress={() => open('whatsapp_click')} /> : null}
      {listing.channels.includes('telegram') ? <Button title="Telegram" variant="secondary" style={{ marginTop: 12 }} onPress={() => open('telegram_click')} /> : null}
      <View style={{ marginTop: 16 }}>
        <Checkbox checked={consent} onChange={setConsent} label={sent ? 'Контакт передан автору — он с вами свяжется' : 'Передать автору моё имя и номер, чтобы он перезвонил'} />
      </View>
      <T v="caption" style={{ marginTop: 8 }}>Скажите, что нашли объявление в Кирпичах</T>
    </Sheet>
  );
}

/** C-13: жалоба на объявление / Reels / профиль. */
export function ComplaintSheet({ visible, onClose, targetType, targetId }: { visible: boolean; onClose: () => void; targetType: string; targetId: string }) {
  const reasons = useDict('complaint_reason');
  const [reason, setReason] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);
  const send = async () => {
    setLoading(true);
    try {
      await post('/complaints/', { target_type: targetType, target_id: targetId, reason, comment }, { b2c: true });
      toast('Жалоба отправлена. Спасибо!');
      onClose();
      setReason(null);
      setComment('');
    } catch (e: any) {
      toast(e.message);
    } finally {
      setLoading(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Пожаловаться">
      <ScrollView style={{ maxHeight: 520 }}>
        {(reasons.data || []).map((r: any) => <Radio key={r.code} label={r.name} selected={reason === r.code} onPress={() => setReason(r.code)} />)}
        <Input label="Комментарий" value={comment} onChangeText={setComment} multiline placeholder="Опишите проблему" />
      </ScrollView>
      <Button title="Отправить" onPress={send} disabled={!reason || (reason === 'other' && !comment.trim())} loading={loading} />
    </Sheet>
  );
}

