import { InfiniteData, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File as LocalFile } from 'expo-file-system';
import * as FileSystem from 'expo-file-system/legacy';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { ArrowUpRight, ArrowLeft, Camera, Check, CheckCheck, CircleAlert, FileText, ImageOff, Map, Mic, Paperclip, Pause, Play, Send, Square, Trash2, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, AppState, FlatList, Keyboard, KeyboardAvoidingView, Modal, Platform, StyleSheet, useWindowDimensions, View, ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { API_URL, get, idem, post } from '@/api/client';
import { chatColors as c, ChatMessage, MessagePage } from '@/api/chat';
import { ChatFilePreview, ChatFilePreviewData } from '@/components/ChatFilePreview';
import { TextInput, Avatar, Button, Checkbox, ErrorState, Loader, Sheet, T, toast } from '@/components/ui';
import { money, params } from '@/lib/format';
import { useSession } from '@/stores/session';
import { colors } from '@/theme/tokens';
import { Pressable } from '@/components/Pressable';

type ChatFile = { uri: string; name: string; type: string; webFile?: File; recordedVoice?: boolean };
type PhotoSource = { uri: string; headers?: Record<string, string> };

function FadeIn({ children, ...props }: ViewProps) {
  const [opacity] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => true).then((reduceMotion) => {
      if (!active) return;
      if (reduceMotion) {
        opacity.setValue(1);
        return;
      }
      Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }).start();
    });
    return () => {
      active = false;
      opacity.stopAnimation();
    };
  }, [opacity]);

  return <Animated.View {...props} style={[props.style, { opacity }]}>{children}</Animated.View>;
}

function Voice({ source, tint }: { source: { uri: string; headers: Record<string, string> }; tint: string }) {
  const player = useAudioPlayer(source);
  const status = useAudioPlayerStatus(player);
  const Icon = status.playing ? Pause : Play;
  const seconds = Math.floor(status.duration || 0);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={status.playing ? 'Пауза' : 'Прослушать'}
      onPress={async () => {
        if (status.playing) { player.pause(); return; }
        if (status.currentTime >= status.duration && status.duration) await player.seekTo(0);
        player.play();
      }} style={styles.voice}>
      <Icon size={17} color={tint} fill={tint} />
      <View style={styles.wave}>
        {[5, 8, 12, 8, 15, 9, 5, 12, 16, 9, 5, 12, 16, 8, 6, 12, 8].map((height, index) =>
          <View key={index} style={{ width: 2, height, borderRadius: 1, backgroundColor: tint, opacity: index / 17 <= status.currentTime / (status.duration || 1) ? 1 : 0.5 }} />)}
      </View>
      <T v="caption" color={tint}>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</T>
    </Pressable>
  );
}

function Video({ source }: { source: { uri: string; headers: Record<string, string> } }) {
  const player = useVideoPlayer(source);
  return <VideoView player={player} nativeControls style={styles.attachment} />;
}

function MessageStamp({ time, color, mine, read }: { time: string; color: string; mine: boolean; read: boolean }) {
  const Icon = read ? CheckCheck : Check;
  return (
    <View style={styles.messageStamp} accessible accessibilityLabel={mine ? `${time}, ${read ? 'прочитано' : 'отправлено'}` : time}>
      <T v="micro" color={color} style={styles.stampTime}>{time}</T>
      {mine ? <Icon size={14} color={color} strokeWidth={read ? 2.4 : 1.7} /> : null}
    </View>
  );
}

function PhotoBubble({ source, caption, time, mine, read, onPress }: {
  source: PhotoSource; caption: string; time: string; mine: boolean; read: boolean; onPress: () => void;
}) {
  const { width } = useWindowDimensions();
  const [ratio, setRatio] = useState(4 / 3);
  const [failed, setFailed] = useState(false);
  const maxWidth = Math.floor(Math.min(width * 0.76, 310));
  const maxHeight = 340;
  const photoWidth = Math.floor(Math.min(maxWidth, maxHeight * ratio));
  const photoHeight = Math.round(photoWidth / ratio);

  return (
    <View style={[styles.photoBubble, mine ? styles.outgoing : styles.incoming, { width: photoWidth }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Открыть фото" onPress={onPress}
        style={[styles.photoSurface, { height: photoHeight }]}>
        <Image source={source} recyclingKey={source.uri} style={StyleSheet.absoluteFill} contentFit="contain"
          cachePolicy="memory"
          onLoad={({ source: image }) => {
            setFailed(false);
            if (image.width > 0 && image.height > 0) setRatio(image.width / image.height);
          }}
          onError={() => setFailed(true)} />
        {failed ? <ImageOff color={c.muted} size={24} /> : null}
        {!caption ? <View style={styles.photoClock}>
          <MessageStamp time={time} color={c.white} mine={mine} read={read} />
        </View> : null}
      </Pressable>
      {caption ? <View style={styles.photoCaption}>
        <T v="bodySm" color={mine ? c.white : c.text}>{caption}</T>
        <View style={styles.captionClock}><MessageStamp time={time} color={mine ? c.onBlue : c.muted} mine={mine} read={read} /></View>
      </View> : null}
    </View>
  );
}

function MessageBubble({ item, access, name, photo, onPhoto, onFile }: {
  item: ChatMessage; access: string; name: string; photo?: string;
  onFile: (file: ChatFilePreviewData) => void;
  onPhoto: (source: PhotoSource, save: () => Promise<void>) => void;
}) {
  const tint = item.mine ? c.white : c.text;
  const time = new Date(item.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const source = item.attachment ? { uri: API_URL + item.attachment, headers: { Authorization: `Bearer ${access}` } } : null;
  const saveFile = async () => {
    if (!source) return;
    try {
      if (Platform.OS === 'web') {
        const response = await fetch(source.uri, { headers: source.headers });
        if (!response.ok) throw new Error('download');
        const url = URL.createObjectURL(await response.blob());
        const link = document.createElement('a');
        link.href = url;
        link.download = item.filename;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
      }
      const destination = await Directory.pickDirectoryAsync();
      await LocalFile.downloadFileAsync(source.uri, new LocalFile(destination, item.filename), { headers: source.headers });
      toast('Файл сохранён');
    } catch {
      toast('Не удалось сохранить файл');
    }
  };
  return (
    <View style={[styles.messageRow, item.mine && { justifyContent: 'flex-end' }]}>
      {!item.mine ? <Avatar name={name} uri={photo} size={36} /> : null}
      {source && item.kind === 'image' ? (
        <PhotoBubble key={source.uri} source={source} caption={item.text} time={time} mine={item.mine} read={!!item.read_at} onPress={() => onPhoto(source, saveFile)} />
      ) : (
        <View style={[styles.bubble, item.mine ? styles.outgoing : styles.incoming]}>
          {source && item.kind === 'video' ? <Video source={source} /> : null}
          {source && item.kind === 'audio' ? <Voice source={source} tint={tint} /> : null}
          {source && item.kind === 'file' ? (
            <Pressable accessibilityRole="button" onPress={() => onFile({ uri: item.attachment!, name: item.filename, save: saveFile })} style={styles.voice}>
              <FileText size={19} color={tint} /><T v="bodySm" color={tint} numberOfLines={2} ellipsizeMode="middle" style={{ flexShrink: 1 }}>{item.filename}</T>
            </Pressable>
          ) : null}
          {item.text ? <T v="bodySm" color={tint}>{item.text}</T> : null}
          <View style={styles.captionClock}>
            <MessageStamp time={time} color={item.mine ? c.onBlue : c.muted} mine={item.mine} read={!!item.read_at} />
          </View>
        </View>
      )}
    </View>
  );
}

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const access = useSession((state) => state.access);
  const queryClient = useQueryClient();
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
  const recorderState = useAudioRecorderState(recorder);
  const [phase, setPhase] = useState<'idle' | 'starting' | 'recording' | 'stopping'>('idle');
  const [waveform, setWaveform] = useState<number[]>([]);
  const seconds = Math.floor(recorderState.durationMillis / 1000);
  const elapsed = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

  useEffect(() => {
    if (phase !== 'recording') return;
    const timer = setInterval(() => {
      const { isRecording, metering } = recorder.getStatus();
      if (!isRecording) return;
      const height = 3 + 20 * Math.max(0, Math.min(1, ((metering ?? -55) + 55) / 55));
      setWaveform((previous) => [...previous.slice(-23), height]);
    }, 100);
    return () => clearInterval(timer);
  }, [phase, recorder]);
  const clientId = useRef(idem());
  const recording = useRef(false);
  useEffect(() => () => {
    if (recording.current) void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
  }, []);
  const [text, setText] = useState('');
  const [file, setFile] = useState<ChatFile>();
  const [attachmentsOpen, setAttachmentsOpen] = useState(false);
  const afterAttachmentDismiss = useRef<(() => void) | undefined>(undefined);

  const runAttachmentAction = (action: () => void) => {
    if (Platform.OS === 'ios') afterAttachmentDismiss.current = action;
    setAttachmentsOpen(false);
    if (Platform.OS !== 'ios') action();
  };

  const onAttachmentDismiss = () => {
    const action = afterAttachmentDismiss.current;
    afterAttachmentDismiss.current = undefined;
    action?.();
  };
  const [filePreview, setFilePreview] = useState<ChatFilePreviewData>();
  const [photoPreview, setPhotoPreview] = useState<{ source: PhotoSource; save?: () => Promise<void> }>();
  const photoDraft = file && (file.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif|gif|avif)$/i.test(file.name)) ? file : undefined;
  const [consent, setConsent] = useState(false);
  const queryKey = ['chat', access, id];
  const focused = useIsFocused();
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const query = useInfiniteQuery({
    queryKey, enabled: !!access && !!id, initialPageParam: '',
    queryFn: ({ pageParam }) => get<MessagePage>(`/chat/${id}/`, { cursor: pageParam || undefined }),
    getNextPageParam: (page) => page.next ? new URL(page.next).searchParams.get('cursor') ?? undefined : undefined,
    refetchInterval: focused && foreground ? 5000 : false,
  });
  const conversation = query.data?.pages[0]?.conversation;
  const messages = query.data?.pages.flatMap((page) => page.results) ?? [];
  const [visibleIds, setVisibleIds] = useState<string[]>([]);
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: { item: ChatMessage }[] }) => {
    setVisibleIds(viewableItems.map(({ item }) => item.id));
  }, []);
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => setForeground(state === 'active'));
    return () => listener.remove();
  }, []);
  const newestVisibleUnread = messages.find((message) => !message.mine && !message.read_at && visibleIds.includes(message.id))?.id;
  const pendingRead = useRef<string | null>(null);
  const { mutate: markRead } = useMutation({
    mutationFn: (messageId: string) => post(`/chat/${id}/read/`, { message_id: messageId }),
    retry: 2,
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['chat', access] }); },
    onError: () => { pendingRead.current = null; },
  });
  useEffect(() => {
    if (!focused || !foreground || !newestVisibleUnread || pendingRead.current === newestVisibleUnread) return;
    pendingRead.current = newestVisibleUnread;
    markRead(newestVisibleUnread);
  }, [focused, foreground, markRead, newestVisibleUnread]);
  const send = useMutation({
    mutationFn: async (attachment: ChatFile | undefined) => {
      if (!attachment) return post<ChatMessage>(`/chat/${id}/`, { text, consent, client_id: clientId.current });
      const form = new FormData();
      form.append('text', attachment.recordedVoice ? '' : text);
      form.append('consent', String(consent));
      form.append('client_id', clientId.current);
      if (Platform.OS === 'web') {
        const blob = attachment.webFile ?? await (await fetch(attachment.uri)).blob();
        form.append('attachment', blob, attachment.name);
      } else {
        form.append('attachment', { uri: attachment.uri, name: attachment.name, type: attachment.type } as unknown as Blob);
      }
      return post<ChatMessage>(`/chat/${id}/`, form, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 90000 });
    },
    onSuccess: (message, attachment) => {
      const first = queryClient.getQueryData<InfiniteData<MessagePage>>(queryKey);
      if (first?.pages.length && !first.pages.some((page) => page.results.some((item) => item.id === message.id))) {
        const [latest, ...older] = first.pages;
        queryClient.setQueryData(queryKey, { ...first, pages: [{ ...latest, results: [message, ...latest.results] }, ...older] });
      }
      clientId.current = idem();
      if (!attachment?.recordedVoice) setText('');
      setFile(undefined);
      setConsent(false);
      void queryClient.invalidateQueries({ queryKey: ['chat', access] });
    },
    onError: (error, attachment) => {
      if (attachment?.recordedVoice) {
        setFile(attachment);
        toast('Не удалось отправить голосовое. Нажмите «Отправить», чтобы повторить.');
      } else {
        toast(error.message);
      }
    },
  });

  const chooseFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
      const asset = result.assets?.[0];
      if (!asset) return;
      if ((asset.size ?? 0) > 25 * 1024 * 1024) { toast('Максимальный размер файла — 25 МБ'); return; }
      setFile({ uri: asset.uri, name: asset.name, type: asset.mimeType ?? 'application/octet-stream', webFile: asset.file });
    } catch (error) {
      if (__DEV__ && error && typeof error === 'object' && 'code' in error) {
        console.warn('Chat document picker:', error.code);
      }
      toast('Не удалось выбрать файл');
    }
  };
  const chooseMedia = async (fromCamera: boolean) => {
    try {
      if (fromCamera && Platform.OS !== 'web' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
        toast('Разрешите доступ к камере');
        return;
      }
      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.8 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 0.8 });
      const asset = result.assets?.[0];
      if (!asset) return;
      if ((asset.fileSize ?? 0) > 25 * 1024 * 1024) { toast('Максимальный размер файла — 25 МБ'); return; }
      const video = asset.type === 'video';
      setFile({ uri: asset.uri, name: asset.fileName ?? (video ? 'Видео.mp4' : 'Фото.jpg'),
        type: asset.mimeType ?? (video ? 'video/mp4' : 'image/jpeg'), webFile: asset.file });
    } catch { toast(fromCamera ? 'Не удалось открыть камеру' : 'Не удалось открыть галерею'); }
  };
  const startVoice = async () => {
    Keyboard.dismiss();
    setWaveform([]);
    setPhase('starting');
    try {
      if (!(await AudioModule.requestRecordingPermissionsAsync()).granted) {
        toast('Разрешите доступ к микрофону');
        setPhase('idle');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      recording.current = true;
      setPhase('recording');
    } catch {
      setPhase('idle');
      void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      toast('Не удалось начать запись');
    }
  };

  const stopVoice = async (keep: boolean) => {
    if (!recording.current) return;
    recording.current = false;
    setPhase('stopping');
    try {
      await recorder.stop();
      const uri = recorder.uri;
      if (keep && uri) {
        const web = Platform.OS === 'web';
        send.mutate({ uri, name: web ? 'Голосовое.webm' : 'Голосовое.m4a',
          type: web ? 'audio/webm' : 'audio/mp4', recordedVoice: true });
      } else if (keep) {
        toast('Не удалось сохранить голосовое');
      } else if (uri?.startsWith('file://')) {
        void FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
      }
      setPhase('idle');
      void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    } catch {
      recording.current = true;
      setPhase('recording');
      toast('Не удалось остановить запись');
    }
  };

  const listing = conversation?.listing;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Назад" onPress={() => router.canGoBack() ? router.back() : router.replace('/messages')} style={styles.back}>
          <ArrowLeft size={18} color={c.text} />
        </Pressable>
        {conversation ? <>
          <Avatar name={conversation.peer.name} uri={conversation.peer.photo ?? undefined} size={48} />
          <View style={{ flex: 1 }}>
            <T v="subheading" weight={600} numberOfLines={1}>{conversation.peer.name}</T>
            <T v="caption">{conversation.subject}</T>
          </View>
          {conversation.peer.pro_id ? <Pressable accessibilityRole="button" style={styles.profile}
            onPress={() => router.push(`/pro/${conversation.peer.pro_id}`)}><T v="caption">В профиль</T><ArrowUpRight size={13} color={c.muted} /></Pressable> : null}
        </> : <T v="subheading">Сообщения</T>}
      </View>
      {conversation ? <>
        {listing ? <Pressable style={styles.listing} onPress={() => router.push({ pathname: '/listing/[id]', params: { id: listing.id } })}>
          {listing.photo ? <Image source={listing.photo} style={styles.thumbnail} /> : null}
          <View style={{ flex: 1 }}>
            <View style={styles.listingTitle}>
              <Map size={14} color={c.muted} />
              <T v="bodySm" weight={600} color={c.text} numberOfLines={1} style={{ flex: 1 }}>{listing.title}</T>
            </View>
            {params(listing) ? <T v="caption" numberOfLines={1}>{params(listing)}</T> : null}
          </View>
          <T v="bodySm" weight={600}>{money(listing.price, listing.currency)}</T>
        </Pressable> : null}
        <FlatList inverted data={messages}
          keyExtractor={(item) => item.id} onViewableItemsChanged={onViewableItemsChanged} contentContainerStyle={styles.messages} keyboardShouldPersistTaps="handled"
          onEndReached={() => { if (query.hasNextPage && !query.isFetching) void query.fetchNextPage(); }}
          ListEmptyComponent={<T v="caption" style={{ alignSelf: 'center', transform: [{ scaleY: -1 }] }}>Напишите первое сообщение</T>}
          renderItem={({ item, index }) => {
            const day = new Date(item.created_at).toLocaleDateString('ru-RU');
            const olderDay = messages[index + 1] && new Date(messages[index + 1].created_at).toLocaleDateString('ru-RU');
            return <View style={{ gap: 12 }}>
              {day !== olderDay ? <T v="caption" style={styles.day}>{day === new Date().toLocaleDateString('ru-RU') ? 'Сегодня' : day}</T> : null}
              <MessageBubble item={item} access={access!} name={conversation.peer.name} photo={conversation.peer.photo ?? undefined}
                onFile={setFilePreview} onPhoto={(source, save) => setPhotoPreview({ source, save })} />
            </View>;
          }} />
        {conversation.can_send === false ? (
          <T v="caption" center style={{ padding: 16, paddingBottom: Math.max(insets.bottom, 16) }}>Переписка по этой заявке завершена</T>
        ) : <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          {conversation.can_share_contact ? <Checkbox checked={consent} onChange={setConsent} label="Передать автору моё имя и номер" /> : null}
          {file ? <View style={styles.pending}>
            {photoDraft ? <Pressable accessibilityRole="button" accessibilityLabel="Предпросмотр фото"
              disabled={send.isPending} onPress={() => setPhotoPreview({ source: { uri: photoDraft.uri } })}>
              <Image source={photoDraft.uri} style={styles.draftPhoto} contentFit="cover" />
            </Pressable> : null}
            <T v="caption" numberOfLines={1} style={{ flex: 1 }}>{file.name}</T>
            <Pressable accessibilityRole="button" accessibilityLabel="Убрать вложение"
              onPress={() => setFile(undefined)} disabled={send.isPending}><T v="caption">Убрать</T></Pressable>
          </View> : null}
          {send.isError && (text.trim() || file) ? (
            <FadeIn style={styles.sendStatus} accessibilityLiveRegion="polite">
              <CircleAlert size={16} color={colors.danger} />
              <T v="caption" color={colors.danger} style={{ flex: 1 }}>Не отправлено</T>
              <Pressable accessibilityRole="button" onPress={() => send.mutate(file)}>
                <T v="caption" color={c.outgoing} weight={600}>Повторить</T>
              </Pressable>
            </FadeIn>
          ) : null}
          {send.isPending && send.variables?.recordedVoice ? (
            <FadeIn key="sending-voice" style={styles.recordingRow}>
              <ActivityIndicator color={c.outgoing} style={styles.tool} />
              <T v="bodySm" accessibilityLiveRegion="polite">Отправляем голосовое…</T>
            </FadeIn>
          ) : phase === 'idle' ? (
            <FadeIn key="composer" style={styles.composer}>
              <Pressable accessibilityRole="button" accessibilityLabel="Прикрепить файл"
                style={({ pressed }) => [styles.tool, pressed && styles.toolPressed]}
                onPress={() => { Keyboard.dismiss(); setAttachmentsOpen(true); }} disabled={send.isPending}>
                <Paperclip size={22} color={c.text} />
              </Pressable>
              <TextInput placeholder="Напишите сообщение" placeholderTextColor={c.muted}
                style={styles.input} multiline maxLength={4000} value={text} onChangeText={setText} editable={!send.isPending} />
              {send.isPending ? (
                <FadeIn key="sending" style={styles.tool}>
                  <ActivityIndicator color={c.outgoing} accessibilityLabel="Отправляем сообщение" />
                </FadeIn>
              ) : text.trim() || file ? (
                <FadeIn key="send">
                  <Pressable accessibilityRole="button" accessibilityLabel="Отправить"
                    style={({ pressed }) => [styles.tool, pressed && styles.toolPressed]} onPress={() => send.mutate(file)}>
                    <Send size={23} color={c.outgoing} />
                  </Pressable>
                </FadeIn>
              ) : (
                <FadeIn key="mic">
                  <Pressable accessibilityRole="button" accessibilityLabel="Записать голосовое"
                    style={({ pressed }) => [styles.tool, pressed && styles.toolPressed]} onPress={() => { void startVoice(); }}>
                    <Mic size={22} color={c.text} />
                  </Pressable>
                </FadeIn>
              )}
            </FadeIn>
          ) : (
            <FadeIn key="recording" style={styles.recordingRow}>
              {phase === 'recording' ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Удалить запись" style={styles.tool}
                  onPress={() => { void stopVoice(false); }}><Trash2 size={21} color={c.muted} /></Pressable>
              ) : <ActivityIndicator color={colors.danger} style={styles.tool} />}
              <View style={styles.recordingPill}>
                <View style={styles.recordingDot} />
                {phase === 'recording' ? <>
                  <T v="bodySm" color={colors.danger} style={styles.recordingTime}>{elapsed}</T>
                  <View style={styles.recordingWave} accessible={false}>
                    {waveform.map((height, index) => <View key={index} style={[styles.recordingBar, { height }]} />)}
                  </View>
                </> : <T v="bodySm" color={c.text} accessibilityLiveRegion="polite">
                  {phase === 'starting' ? 'Запускаем запись…' : 'Завершаем запись…'}
                </T>}
              </View>
              {phase === 'recording' ? <Pressable accessibilityRole="button" accessibilityLabel="Остановить и отправить голосовое"
                style={styles.stop} onPress={() => { void stopVoice(true); }}>
                <Square size={17} color={c.white} fill={c.white} />
              </Pressable> : <View style={styles.tool} />}
            </FadeIn>
          )}
        </View>}
      </> : query.error ? <ErrorState error={query.error} onRetry={query.refetch} /> : access ? <Loader /> : <T style={{ padding: 20 }}>Войдите, чтобы открыть переписку.</T>}
      {filePreview ? <ChatFilePreview key={filePreview.uri} file={filePreview} onClose={() => setFilePreview(undefined)} /> : null}
      <Modal visible={!!photoPreview} animationType="fade" onRequestClose={() => setPhotoPreview(undefined)}>
        {photoPreview ? <View style={[styles.photoViewer, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <View style={styles.photoHeader}>
            <Pressable accessibilityRole="button" accessibilityLabel="Закрыть фото"
              style={styles.tool} onPress={() => setPhotoPreview(undefined)}><X color={c.white} size={25} /></Pressable>
            {photoPreview.save ? <Pressable accessibilityRole="button" style={styles.toolText}
              onPress={photoPreview.save}><T v="bodySm" color={c.white}>Сохранить</T></Pressable> : null}
          </View>
          <Image source={photoPreview.source} recyclingKey={photoPreview.source.uri} style={styles.photoFull} contentFit="contain" />
        </View> : null}
      </Modal>
      <Sheet visible={attachmentsOpen} title="Вложение" onClose={() => setAttachmentsOpen(false)} onDismiss={onAttachmentDismiss}>
        <Button title="Фото или видео" variant="secondary" style={{ marginBottom: 8 }}
          onPress={() => runAttachmentAction(() => { void chooseMedia(false); })} />
        <Button title="Камера" icon={<Camera size={20} color={c.text} />} variant="secondary" style={{ marginBottom: 8 }}
          onPress={() => runAttachmentAction(() => { void chooseMedia(true); })} />
        <Button title="Файл" variant="secondary" onPress={() => runAttachmentAction(() => { void chooseFile(); })} />
        {text.trim() && !file ? <Button title="Записать голосовое" variant="secondary" style={{ marginTop: 8 }}
          onPress={() => runAttachmentAction(() => { void startVoice(); })} /> : null}
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.canvas },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingBottom: 16, backgroundColor: c.white, borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  back: { borderWidth: StyleSheet.hairlineWidth, borderColor: c.muted, borderRadius: 18, width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: StyleSheet.hairlineWidth, borderColor: c.muted, borderRadius: 18, paddingHorizontal: 9, paddingVertical: 4 },
  day: { alignSelf: 'center', backgroundColor: c.white, paddingHorizontal: 8, borderRadius: 6 },
  listing: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 12 },
  thumbnail: { width: 48, height: 48, borderRadius: 7 },
  listingTitle: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  messages: { padding: 16, gap: 14 },
  messageRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 9 },
  bubble: { maxWidth: '76%', borderRadius: 15, paddingHorizontal: 12, paddingVertical: 8 },
  outgoing: { backgroundColor: c.outgoing, borderTopRightRadius: 3 },
  incoming: { backgroundColor: c.incoming, borderTopLeftRadius: 3 },
  photoBubble: { borderRadius: 15, overflow: 'hidden' },
  photoSurface: { backgroundColor: c.field, alignItems: 'center', justifyContent: 'center' },
  photoClock: { position: 'absolute', bottom: 7, right: 7, borderRadius: 11, backgroundColor: colors.scrimStrong, paddingHorizontal: 7, paddingVertical: 3 },
  messageStamp: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stampTime: { fontVariant: ['tabular-nums'] },
  sendStatus: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 34, paddingHorizontal: 9 },
  photoCaption: { paddingHorizontal: 11, paddingTop: 7, paddingBottom: 6 },
  captionClock: { alignSelf: 'flex-end', marginTop: 3 },
  attachment: { width: 170, height: 124, borderRadius: 10 },
  voice: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 32 },
  wave: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  footer: { backgroundColor: c.white, borderTopLeftRadius: 10, borderTopRightRadius: 10, paddingTop: 8, paddingHorizontal: 10 },
  recordingRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48 },
  recordingPill: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, borderRadius: 8, backgroundColor: colors.dangerTint, paddingHorizontal: 11 },
  recordingDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.danger },
  recordingTime: { fontVariant: ['tabular-nums'] },
  recordingWave: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 3, overflow: 'hidden' },
  recordingBar: { width: 2, borderRadius: 1, backgroundColor: colors.danger },
  stop: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48 },
  tool: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  toolPressed: { opacity: 0.65 },
  input: { flex: 1, minWidth: 0, borderRadius: 8, backgroundColor: c.field, minHeight: 44, maxHeight: 112, paddingHorizontal: 12, paddingVertical: 12, fontSize: 14, lineHeight: 20, textAlignVertical: 'center', includeFontPadding: false, color: c.text },
  draftPhoto: { width: 58, height: 58, borderRadius: 9, backgroundColor: c.field },
  photoViewer: { flex: 1, backgroundColor: colors.abyss },
  photoHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 10 },
  toolText: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  photoFull: { flex: 1, width: '100%' },
  pending: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 3 },
});
