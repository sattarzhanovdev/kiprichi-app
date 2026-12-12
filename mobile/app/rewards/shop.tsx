import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import React, { useRef, useState } from 'react';
import { View } from 'react-native';

import { get, idem, post } from '@/api/client';
import { ArtEmpty, ArtName, ArtTile, Chip, Panel } from '@/components/MockKit';
import { Button, Header, Loader, Screen, Sheet, T, tabular, toast } from '@/components/ui';
import { money, num } from '@/lib/format';
import { track } from '@/lib/analytics';
import { colors, radius } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

const SHOP_ART: Record<string, ArtName> = { raise: 'building', highlight: 'villa', analytics_report: 'plans', slot: 'blocks' };

/** BON-04: каталог вознаграждений + BON-07: подтверждение списания (идемпотентно — двойное нажатие не спишет дважды). */
export default function Shop() {
  const qc = useQueryClient();
  const items = useQuery({ queryKey: ['reward-items'], queryFn: () => get('/rewards/items/', undefined, { b2c: true }) });
  const bal = useQuery({ queryKey: ['balance'], queryFn: () => get('/rewards/balance/', undefined, { b2c: true }) });
  const mine = useQuery({ queryKey: ['my-published'], queryFn: () => get('/properties/', { publication: 'PUBLISHED', page_size: 50 }, { b2c: true }) });
  const [item, setItem] = useState<any>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const key = useRef(idem());
  if (items.isLoading) return <Loader />;
  const open = (i: any) => { key.current = idem(); setTarget(null); setItem(i); };
  const confirm = async () => {
    setLoading(true);
    try {
      await post('/rewards/redeem/', { item: item.code, target_id: target }, { headers: { 'Idempotency-Key': key.current }, b2c: true });
      track('reward_redeemed', item.code);
      toast(`Списано ${item.cost} кирпичей`);
      setItem(null);
      qc.invalidateQueries();
    } catch (e: any) { toast(e.message); } finally { setLoading(false); }
  };
  const listings = (mine.data?.results || []).filter((p: any) => p.listing?.status === 'PUBLISHED');
  return (
    <Screen contentStyle={{ paddingHorizontal: 20 }} header={<Header title="Потратить кирпичи" subtitle={bal.data ? `Баланс: ${num(bal.data.balance)}` : undefined} />}>
      {(items.data || []).map((i: any) => {
        const enough = (bal.data?.balance ?? 0) >= i.cost;
        return (
          <Panel key={i.code} onPress={() => open(i)} style={{ padding: 10, paddingRight: 14, marginBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <ArtTile name={SHOP_ART[i.kind] || 'bricks'} size={56} />
            <View style={{ flex: 1 }}>
              <T v="body" weight={600}>{i.title}</T>
              <T v="caption" color={colors.muted}>{i.description}</T>
            </View>
            <Chip label={num(i.cost)} t={enough ? 'accent' : 'muted'} />
          </Panel>
        );
      })}
      <Sheet visible={!!item} onClose={() => setItem(null)} title="Подтверждение">
        {item ? (
          <>
            <T v="body">{item.title}</T>
            <T v="display" style={[tabular, { marginTop: 8 }]}>−{num(item.cost)}</T>
            <T v="bodySm">Останется: {num((bal.data?.balance ?? 0) - item.cost)} кирпичей</T>
            {item.needs_target ? (
              <View style={{ marginTop: 16 }}>
                <T v="bodySm" weight={500} color={colors.ink} style={{ marginBottom: 8 }}>{item.kind === 'analytics_report' ? 'Выберите объект из избранного' : 'Выберите объявление'}</T>
                <TargetPicker kind={item.kind} listings={listings} value={target} onChange={setTarget} />
              </View>
            ) : null}
            <Button title="Подтвердить" style={{ marginTop: 16 }} loading={loading} onPress={confirm} disabled={(item.needs_target && !target) || (bal.data?.balance ?? 0) < item.cost} />
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}

function TargetPicker({ kind, listings, value, onChange }: { kind: string; listings: any[]; value: string | null; onChange: (id: string) => void }) {
  const favs = useQuery({ queryKey: ['favorites', 'list'], queryFn: () => get('/me/favorites/', { page_size: 50 }, { b2c: true }), enabled: kind === 'analytics_report' });
  const list = kind === 'analytics_report'
    ? (favs.data?.results || []).map((l: any) => ({ id: l.id, title: l.title, price: money(l.price, l.currency), photo: l.photos[0] }))
    : listings.map((p: any) => ({ id: p.listing.id, title: p.title || p.category_name, price: money(p.price, p.currency), photo: p.media[0]?.url }));
  if (!list.length) return <ArtEmpty art="house" title={kind === 'analytics_report' ? 'В избранном пусто' : 'Нет опубликованных объявлений'} />;
  return (
    <View style={{ gap: 8, maxHeight: 280 }}>
      {list.map((l: any) => (
        <Pressable key={l.id} onPress={() => onChange(l.id)} style={{ flexDirection: 'row', alignItems: 'center', padding: 8, borderRadius: radius.card, borderWidth: 1, borderColor: value === l.id ? colors.ember : colors.line }}>
          <Image source={{ uri: l.photo }} style={{ width: 48, height: 48, borderRadius: 8, backgroundColor: colors.warmTile }} />
          <View style={{ marginLeft: 8, flex: 1 }}><T v="bodySm" color={colors.ink} numberOfLines={1}>{l.title}</T><T v="caption">{l.price}</T></View>
        </Pressable>
      ))}
    </View>
  );
}
