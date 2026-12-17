import { InfiniteData, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUp, Flag, MessageCircle, Trash2 } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Keyboard, StyleSheet, useWindowDimensions, View } from 'react-native';

import { del, get, post } from '@/api/client';
import { ComplaintSheet } from '@/components/ListingSheets';
import { Pressable } from '@/components/Pressable';
import { Avatar, Button, ErrorState, Loader, Sheet, T, TextInput, toast } from '@/components/ui';
import { track } from '@/lib/analytics';
import { ago } from '@/lib/format';
import { useSession } from '@/stores/session';
import { colors, inputType } from '@/theme/tokens';

export type CommentTarget = { kind: 'reel' | 'listing'; id: string };
type Comment = {
  id: string; text: string; is_own: boolean; can_delete: boolean; created_at: string;
  author: { name: string; initials: string; photo: string | null; is_author: boolean };
};
type Page = { results: Comment[]; next: string | null; count: number };

const MAX = 500;
/** Шторка закрывается ~190 мс: второе модальное окно iOS открывает только после неё. */
const AFTER_SHEET = 350;
const path = (t: CommentTarget) => (t.kind === 'reel' ? `/reels/${t.id}/comments/` : `/catalog/listings/${t.id}/comments/`);
const keyOf = (t: CommentTarget) => ['comments', t.kind, t.id];

export function useComments(target: CommentTarget, enabled = true) {
  const q = useInfiniteQuery({
    queryKey: keyOf(target),
    queryFn: ({ pageParam }) => get<Page>(path(target), { cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next || undefined,
    enabled,
  });
  // Смещённый курсор может вернуть одну запись дважды, если между страницами появился новый комментарий.
  const items = [...new Map((q.data?.pages ?? []).flatMap((p) => p.results).map((c) => [c.id, c])).values()];
  return { ...q, items, count: q.data?.pages[0]?.count };
}

function CommentRow({ item, onDelete, onReport }: { item: Comment; onDelete?: () => void; onReport?: () => void }) {
  return (
    <View style={st.row}>
      <Avatar name={item.author.name} initials={item.author.initials} uri={item.author.photo} size={36} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={st.meta}>
          <T v="bodySm" weight={600} color={colors.ink} numberOfLines={1} style={{ flexShrink: 1 }}>{item.author.name}</T>
          {item.author.is_author ? <T v="micro" color={colors.ember}>Автор</T> : null}
          <T v="caption">{ago(item.created_at)}</T>
        </View>
        <T v="bodySm" color={colors.ink} style={{ marginTop: 2 }}>{item.text}</T>
      </View>
      {item.can_delete && onDelete ? (
        <Pressable onPress={onDelete} hitSlop={10} style={st.action} accessibilityRole="button" accessibilityLabel="Удалить комментарий">
          <Trash2 size={16} color={colors.steel} />
        </Pressable>
      ) : null}
      {!item.is_own && onReport ? (
        <Pressable onPress={onReport} hitSlop={10} style={st.action} accessibilityRole="button" accessibilityLabel="Пожаловаться на комментарий">
          <Flag size={16} color={colors.steel} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Шторка комментариев: общая для Reels и объявлений. Читают все, пишут вошедшие. */
export function CommentsSheet({ target, visible, onClose, onCount }: {
  target: CommentTarget; visible: boolean; onClose: () => void; onCount?: (count: number) => void;
}) {
  const qc = useQueryClient();
  const { height } = useWindowDimensions();
  const { access, requireAuth } = useSession();
  const q = useComments(target, visible);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const [reported, setReported] = useState<string | null>(null);
  const value = text.trim();

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  /** Правим кэш сразу: ответ сервера уже пришёл, перечитывать весь список незачем. */
  const change = (delta: 1 | -1, update: (items: Comment[], page: number) => Comment[]) => {
    const next = Math.max(0, (q.count ?? 0) + delta);
    qc.setQueryData<InfiniteData<Page>>(keyOf(target), (data) => data && {
      ...data, pages: data.pages.map((p, i) => ({ ...p, count: next, results: update(p.results, i) })),
    });
    onCount?.(next);
  };

  const send = async () => {
    if (!value || sending) return;
    setSending(true);
    try {
      const created = await post<Comment>(path(target), { text: value }, { b2c: true });
      change(1, (items, page) => (page === 0 ? [created, ...items] : items));
      setText('');
      track('comment_sent', target.id, { kind: target.kind });
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Не удалось отправить комментарий');
    } finally {
      setSending(false);
    }
  };

  const remove = (item: Comment) => Alert.alert('Удалить комментарий?', undefined, [
    { text: 'Отмена', style: 'cancel' },
    { text: 'Удалить', style: 'destructive', onPress: async () => {
      try {
        await del(`/comments/${item.id}/`, undefined, { b2c: true });
        change(-1, (items) => items.filter((c) => c.id !== item.id));
      } catch (e) {
        toast(e instanceof Error ? e.message : 'Не удалось удалить комментарий');
      }
    } },
  ]);

  const afterClose = (action: () => void) => {
    Keyboard.dismiss();
    onClose();
    setTimeout(action, AFTER_SHEET);
  };
  const login = () => afterClose(() => requireAuth(() => {}, 'Войдите, чтобы оставить комментарий'));
  const report = (id: string) => afterClose(() => requireAuth(() => setReported(id), 'Войдите, чтобы отправить жалобу'));

  return (
    <>
      <Sheet visible={visible} onClose={onClose} title={q.count ? `Комментарии · ${q.count}` : 'Комментарии'}>
        <View style={{ height: height * (keyboard ? 0.28 : 0.48) }}>
          {q.isLoading ? <Loader /> : q.error && !q.items.length ? <ErrorState error={q.error} onRetry={q.refetch} /> : (
            <FlatList data={q.items} keyExtractor={(c) => c.id} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
              contentContainerStyle={q.items.length ? { paddingBottom: 12 } : st.empty}
              onEndReached={() => { if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage(); }}
              renderItem={({ item }) => <CommentRow item={item} onDelete={() => remove(item)} onReport={() => report(item.id)} />}
              ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator color={colors.ember} /> : undefined}
              ListEmptyComponent={<>
                <MessageCircle size={30} color={colors.steel} strokeWidth={1.5} />
                <T v="subheading" center style={{ marginTop: 10 }}>Пока нет комментариев</T>
                <T v="bodySm" center style={{ marginTop: 4 }}>Напишите первым</T>
              </>} />
          )}
        </View>
        {access ? (
          <View style={st.composer}>
            <TextInput value={text} onChangeText={setText} multiline maxLength={MAX} placeholder="Добавьте комментарий"
              placeholderTextColor={colors.steel} accessibilityLabel="Текст комментария" style={[inputType.body, st.field]} />
            <Pressable onPress={send} disabled={!value || sending} accessibilityRole="button" accessibilityLabel="Отправить комментарий"
              style={[st.send, (!value || sending) && { backgroundColor: colors.mist }]}>
              {sending ? <ActivityIndicator size="small" color={colors.paper} /> : <ArrowUp size={20} color={colors.paper} strokeWidth={2.4} />}
            </Pressable>
          </View>
        ) : <Button title="Войти и написать" onPress={login} />}
      </Sheet>
      <ComplaintSheet visible={!!reported} onClose={() => setReported(null)} targetType="comment" targetId={reported ?? ''} />
    </>
  );
}

/** Блок в карточке объявления: счётчик, последние три комментария и вход в шторку. */
export function CommentsBlock({ target }: { target: CommentTarget }) {
  const [open, setOpen] = useState(false);
  const q = useComments(target);
  const latest = q.items.slice(0, 3);
  return (
    <View style={{ marginTop: 24 }}>
      <T v="heading">{q.count ? `Комментарии · ${q.count}` : 'Комментарии'}</T>
      {latest.length ? latest.map((item) => <CommentRow key={item.id} item={item} />)
        : <T v="bodySm" style={{ marginTop: 6 }}>{q.isLoading ? 'Загружаем…' : q.error ? 'Не удалось загрузить комментарии' : 'Пока нет комментариев. Напишите первым.'}</T>}
      <Button small variant="secondary" style={{ marginTop: 12 }} onPress={() => setOpen(true)}
        title={(q.count ?? 0) > latest.length ? 'Все комментарии' : 'Написать комментарий'} />
      <CommentsSheet target={target} visible={open} onClose={() => setOpen(false)} />
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, paddingVertical: 10 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  action: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  empty: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  field: { flex: 1, minHeight: 44, maxHeight: 110, borderRadius: 22, backgroundColor: colors.fog, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.ember, alignItems: 'center', justifyContent: 'center' },
});
