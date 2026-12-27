// Deck veri modeli. React'tan bağımsız; web paneline aynen taşınabilir.

export type ToggleMode = 'toggle' | 'on' | 'off';

export type DeckAction =
  | { type: 'scene'; scene: string }
  | { type: 'previewScene'; scene: string }
  | { type: 'record'; mode: 'toggle' | 'start' | 'stop' }
  | { type: 'recordPause'; mode: 'toggle' | 'pause' | 'resume' }
  | { type: 'stream'; mode: 'toggle' | 'start' | 'stop' }
  | { type: 'mute'; input: string; mode: ToggleMode }
  | { type: 'volume'; input: string; db: number }
  | { type: 'volumeStep'; input: string; deltaDb: number }
  | { type: 'monitor'; input: string; mode: 'toggle' | 'none' | 'monitorOnly' | 'both' }
  | { type: 'sourceVisibility'; scene: string; source: string; mode: ToggleMode }
  | { type: 'filter'; source: string; filter: string; mode: ToggleMode }
  | { type: 'transition'; name: string; durationMs?: number }
  | { type: 'studioTransition' }
  | { type: 'studioMode'; mode: ToggleMode }
  | { type: 'media'; input: string; mode: 'restart' | 'playPause' | 'stop' | 'next' | 'previous' }
  | { type: 'notify'; text: string; seconds: number; prompt?: boolean }
  | { type: 'replayBuffer'; mode: 'toggle' | 'start' | 'stop' }
  | { type: 'replaySave' }
  | { type: 'chapter'; name?: string }
  | { type: 'screenshot'; source?: string }
  | { type: 'profile'; name: string }
  | { type: 'sceneCollection'; name: string }
  | { type: 'virtualCam'; mode: 'toggle' | 'start' | 'stop' }
  | { type: 'hotkey'; name: string }
  | { type: 'delay'; ms: number }
  | { type: 'page'; pageId: string }
  // Akıllı tuşlar: telefonda yerelde çalışır, istenirse OBS metin kaynağını canlı günceller.
  | { type: 'timer'; mode: 'countdown' | 'stopwatch'; seconds?: number; obsSource?: string; format?: string; doneText?: string }
  | { type: 'counter'; step?: number; obsSource?: string; format?: string }
  // Bilgisayar eylemleri: StudioHub üzerinden Windows'ta çalışır.
  | { type: 'pcKeys'; keys: string }
  | { type: 'pcText'; text: string }
  | { type: 'pcLaunch'; path: string; args?: string }
  | { type: 'pcUrl'; url: string }
  | { type: 'pcMedia'; key: 'playPause' | 'next' | 'previous' | 'stop' }
  | { type: 'pcVolume'; mode: 'up' | 'down' | 'set' | 'mute' | 'unmute' | 'toggleMute'; value?: number }
  | { type: 'pcSlide'; dir: 'next' | 'previous' | 'first' | 'last' | 'start' | 'end' | 'black' }
  | { type: 'pcFocus'; query: string }
  | { type: 'pcAppAudio'; app: string; mode: 'set' | 'up' | 'down' | 'mute' | 'unmute' | 'toggleMute'; value?: number };

export type DeckActionType = DeckAction['type'];

export interface DeckButton {
  id: string;
  label: string;
  icon?: string;
  color: string;
  actions: DeckAction[];
  /** Uzun basınca çalışacak ikinci eylem listesi (basılı tutarak onay kapalıyken). */
  longPressActions?: DeckAction[];
  /** Yanlışlıkla basmayı önlemek için basılı tutmayı ister. */
  confirm?: boolean;
  /** Butonun OBS durumuna göre renk değiştirmesi (varsayılan açık). */
  showState?: boolean;
  /** Izgarada boşluk bırakmak için görünmez buton. */
  spacer?: boolean;
}

export interface DeckPage {
  id: string;
  name: string;
  /** Alt sekmedeki simge (Ionicons adı). Belirtilmezse sayfanın türünden çıkarılır (`pageIcon`). */
  icon?: string;
  /** Tuş ızgarası olmayan sayfa türü (tuş listesi boş kalır): "mixer" ses kaydırıcıları, "chat" Twitch sohbeti. */
  kind?: 'mixer' | 'chat';
  /** Sohbet sayfasında izlenen Twitch kanalı. */
  channel?: string;
  /** Tuşların üstünde (yatayda yanında) OBS'in canlı yayın görüntüsü. Belirtilmezse yalnız "Sahneler" sayfasında açık. */
  preview?: boolean;
  cols: number;
  rows: number;
  buttons: DeckButton[];
}

export interface DeckProfile {
  /** Çoklu profil desteği için benzersiz kimlik (eski JSON'larda yoksa doğrulamada atanır). */
  id?: string;
  version: 1;
  name: string;
  pages: DeckPage[];
  /** OBS sahnelerini izleyen sayfa: bağlanınca ve sahne listesi değişince tuşları eşitlenir. */
  autoScenesPageId?: string;
  /** OBS'teki "Ses Efektleri" sahnesinin kaynaklarını izleyen sayfa. */
  autoSfxPageId?: string;
  /** Otomatik sayfalara bir kez eklenmiş OBS adları: kullanıcı tuşu sildiyse yeniden eklenmez. */
  autoSeen?: string[];
}

export const isPcAction = (a: DeckAction) => a.type.startsWith('pc');
export const isLocalAction = (a: DeckAction) =>
  a.type === 'page' || a.type === 'delay' || a.type === 'timer' || a.type === 'counter';

/** Sayfada canlı önizleme gösterilir mi: açıkça seçilmediyse OBS sahnelerini izleyen sayfada açık. */
export const pageShowsPreview = (page: DeckPage, profile: Pick<DeckProfile, 'autoScenesPageId'>) =>
  !page.kind && (page.preview ?? page.id === profile.autoScenesPageId);

/** Alt sekmedeki simge: sayfada seçilmişse o, yoksa sayfanın türüne göre. */
export function pageIcon(page: DeckPage, profile: Pick<DeckProfile, 'autoScenesPageId' | 'autoSfxPageId'>, index: number): string {
  if (page.icon) return page.icon;
  if (page.kind === 'mixer') return 'options';
  if (page.kind === 'chat') return 'chatbubbles';
  if (page.id === profile.autoScenesPageId) return 'albums';
  if (page.id === profile.autoSfxPageId) return 'musical-notes';
  return index === 0 ? 'home' : 'grid';
}

/** Sayfa ayarlarında seçilebilen sekme simgeleri. */
export const PAGE_ICONS = [
  'home', 'albums', 'musical-notes', 'options', 'desktop', 'easel', 'game-controller',
  'videocam', 'mic', 'radio', 'chatbubbles', 'sparkles', 'layers', 'timer', 'bookmark', 'star', 'grid',
] as const;

/**
 * Yalnız stüdyo modunda anlamı olan tuş ("Yayına al" gibi): stüdyo modu kapalıyken ızgarada gösterilmez.
 * Bekleme dışındaki bütün eylemleri stüdyo geçişi olmalı; karışık tuşlar her zaman görünür.
 */
export function studioOnly(b: DeckButton): boolean {
  const acts = b.actions.filter((a) => a.type !== 'delay');
  return acts.length > 0 && acts.every((a) => a.type === 'studioTransition');
}

/** OBS kurulum betiğinin oluşturduğu adlar; DeckPad varsayılanları bunlarla eşleşir. */
export const OBS_NAMES = {
  sfxScene: 'Ses Efektleri',
  slideshow: 'Slayt gösterisi',
  /** Her sahnede duran boş metin kaynağı; "Ekrana yazı göster" bunu doldurup boşaltır. */
  notify: 'Bildirim',
} as const;

export const newId = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** Varsayılan desteden gelen özel girişler. Bağlanınca OBS'teki gerçek adla çözülür. */
export const SPECIAL_INPUTS = {
  $mic1: 'mic1',
  $mic2: 'mic2',
  $desktop1: 'desktop1',
  $desktop2: 'desktop2',
} as const;
export type SpecialInputToken = keyof typeof SPECIAL_INPUTS;

export const isSpecialToken = (s: string): s is SpecialInputToken => s in SPECIAL_INPUTS;
