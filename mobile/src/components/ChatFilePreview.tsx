import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { X } from 'lucide-react-native';
import React, { useState } from 'react';
import { Modal, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { get } from '@/api/client';
import { Button, ErrorState, Loader, T } from '@/components/ui';
import { colors } from '@/theme/tokens';
import { Pressable } from './Pressable';

export type ChatFilePreviewData = {
  uri: string;
  name: string;
  save: () => Promise<void>;
};

export function ChatFilePreview({ file, onClose }: { file: ChatFilePreviewData; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState(1);
  const isPdf = /\.pdf$/i.test(file.name);
  const preview = useQuery({
    queryKey: ['chat-pdf-preview', file.uri, page],
    queryFn: () => get<{ image: string; page_count: number }>(`${file.uri.replace(/^\/api\/v1/, '')}preview/${page}/`),
    enabled: isPdf,
    retry: false,
    gcTime: 0,
  });
  const pageCount = preview.data?.page_count;

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.canvas, paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: 12, gap: 12 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Закрыть файл" onPress={onClose} hitSlop={8}>
            <X size={24} color={colors.ink} />
          </Pressable>
          <T v="body" weight={600} numberOfLines={2} style={{ flex: 1 }}>{file.name}</T>
          <Button small variant="secondary" title="Сохранить" onPress={file.save} />
        </View>
        <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 12 }}>
          {!isPdf ? <T v="bodySm" style={{ textAlign: 'center' }}>Для этого формата предпросмотр недоступен.</T>
            : preview.isPending ? <Loader />
            : preview.error ? <ErrorState error={preview.error} onRetry={preview.refetch} />
            : <Image source={{ uri: `data:image/jpeg;base64,${preview.data.image}` }} cachePolicy="none"
                accessibilityLabel={`Страница ${page}`} accessible contentFit="contain" style={{ flex: 1 }} />}
        </View>
        {isPdf && (page > 1 || (pageCount ?? 0) > 1) ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12 }}>
            <Button small variant="secondary" title="Назад" onPress={() => setPage(page - 1)} disabled={page <= 1} />
            <T v="caption">{pageCount ? `${page} / ${pageCount}` : page}</T>
            <Button small variant="secondary" title="Далее" onPress={() => setPage(page + 1)} disabled={!pageCount || page >= pageCount} />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
