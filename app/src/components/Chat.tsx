import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { cleanChannel, twitchChat, useChat, type ChatMessage } from '../chat/twitch';
import type { DeckPage } from '../deck/model';
import { updatePage, useDeck } from '../deck/store';
import { obsClient } from '../obs/client';
import { useAppActive } from '../obs/thumbs';
import { font, navy, radius, space } from '../theme';
import { Btn, Field, Hint, toast } from './ui';

/** Yayına verilen sohbet mesajının ekranda kalma süresi (sn) ve en çok uzunluğu. */
const SHOW_SECONDS = 8;
const SHOW_MAX = 140;

/** Sohbet sayfası: Twitch kanalını canlı izler; mesaja basılı tutunca OBS'teki "Bildirim" yazısında gösterir. */
export function ChatView({ page }: { page: DeckPage }) {
  const channel = page.channel ?? '';
  const status = useChat((s) => s.status);
  // Liste ters çizilir (en yeni altta): kullanıcı yukarı kaydırınca yeni mesajlar yerini bozmaz.
  const messages = useChat((s) => s.messages);
  const active = useAppActive();

  // Bağlantı yalnız sayfa ekrandayken ve uygulama öndeyken açık.
  useEffect(() => {
    if (!channel || !active) return;
    twitchChat.start(channel);
    return () => twitchChat.stop();
  }, [channel, active]);

  const show = useCallback(async (m: ChatMessage) => {
    const line = `${m.name}: ${m.text}`;
    try {
      await obsClient.showNotification(line.length > SHOW_MAX ? `${line.slice(0, SHOW_MAX - 1)}…` : line, SHOW_SECONDS);
      toast('Mesaj yayında gösteriliyor');
    } catch {
      toast(obsClient.connected ? 'OBS\'te "Bildirim" yazısı bulunamadı' : "Yayında göstermek için OBS'e bağlan", 'error');
    }
  }, []);

  if (!channel) return <ChannelForm page={page} />;

  const led = status === 'connected' ? navy.success : status === 'error' ? navy.live : navy.warning;
  return (
    <View style={styles.fill}>
      <View style={styles.head}>
        <View style={[styles.dot, { backgroundColor: led }]} />
        <Text style={styles.channel} numberOfLines={1}>{channel}</Text>
        <Text style={styles.meta}>{status === 'connected' ? 'Twitch sohbeti' : status === 'error' ? 'Yeniden deneniyor…' : 'Bağlanıyor…'}</Text>
      </View>
      {messages.length ? (
        <FlatList
          inverted
          data={[...messages].reverse()}
          keyExtractor={(m) => m.id}
          renderItem={({ item }) => <Line m={item} onShow={show} />}
          contentContainerStyle={styles.list}
        />
      ) : (
        <View style={styles.empty}>
          <Ionicons name="chatbubbles-outline" size={40} color={navy.textMuted} />
          <Text style={styles.emptyText}>Yeni mesajlar burada görünür. Bir mesajı yayında göstermek için basılı tut.</Text>
        </View>
      )}
    </View>
  );
}

const ROLE_LABEL = { broadcaster: 'Yayıncı', mod: 'Moderatör' } as const;

const Line = memo(function Line({ m, onShow }: { m: ChatMessage; onShow: (m: ChatMessage) => void }) {
  return (
    <Pressable
      onLongPress={() => onShow(m)}
      accessibilityHint="Yayında göstermek için basılı tut"
      style={({ pressed }) => [styles.line, pressed && { backgroundColor: navy.surfaceHigh }]}
    >
      <Text style={styles.text}>
        <Text style={[styles.name, { color: readable(m.color) }]}>{m.name}</Text>
        {m.role ? <Text style={styles.role}> {ROLE_LABEL[m.role]}</Text> : null}
        {'  '}
        {m.text}
      </Text>
    </Pressable>
  );
});

/** Twitch ad renkleri koyu olabilir (ör. #0000FF); koyu zeminde okunmayanların yerine vurgu rengi. */
function readable(hex?: string): string {
  if (!hex) return navy.accent;
  const n = parseInt(hex.slice(1), 16);
  const luma = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return luma < 90 ? navy.accent : hex;
}

export function ChannelForm({ page }: { page: DeckPage }) {
  const mutate = useDeck((s) => s.mutate);
  const [value, setValue] = useState(page.channel ?? '');
  const inputRef = useRef(value);
  inputRef.current = value;
  const save = () => {
    const channel = cleanChannel(inputRef.current);
    if (!channel) {
      toast('Geçerli bir Twitch kanal adı yaz', 'error');
      return;
    }
    mutate((p) => updatePage(p, page.id, (pg) => ({ ...pg, channel })));
  };
  return (
    <View style={styles.form}>
      <Field label="Twitch kanalı" value={value} onChangeText={setValue} placeholder="kanaladi" autoCapitalize="none" onSubmitEditing={save} />
      <Hint>Yalnız okunur; Twitch hesabı ya da şifre gerekmez.</Hint>
      <Btn title="Sohbeti izle" icon="chatbubbles" onPress={save} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6, paddingBottom: 8 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  channel: { color: navy.text, fontFamily: font.keyBold, fontSize: 17, flexShrink: 1 },
  meta: { color: navy.textMuted, fontFamily: font.medium, fontSize: 13 },
  list: { paddingVertical: 6 },
  line: { paddingVertical: 7, paddingHorizontal: 10, borderRadius: radius.sm },
  text: { color: navy.text, fontFamily: font.body, fontSize: 16, lineHeight: 22 },
  name: { fontFamily: font.bold },
  role: { color: navy.warning, fontFamily: font.semi, fontSize: 12.5 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: space.xl },
  emptyText: { color: navy.textMuted, fontFamily: font.medium, fontSize: 16, textAlign: 'center', maxWidth: 340, lineHeight: 22 },
  form: { gap: space.md, padding: space.md, width: '100%', maxWidth: 460, alignSelf: 'center' },
});
