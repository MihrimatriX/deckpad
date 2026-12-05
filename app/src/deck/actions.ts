import type { DeckAction, DeckActionType, DeckButton } from './model';
import { isSpecialToken } from './model';

/** Eylem seçicide görünen kategoriler. */
export const ACTION_GROUPS: { title: string; types: DeckActionType[] }[] = [
  { title: 'Kayıt ve yayın', types: ['record', 'recordPause', 'stream', 'chapter', 'screenshot', 'replaySave', 'replayBuffer', 'virtualCam'] },
  { title: 'Sahneler ve geçişler', types: ['scene', 'previewScene', 'studioTransition', 'studioMode', 'transition', 'profile', 'sceneCollection'] },
  { title: 'Kaynaklar ve efektler', types: ['notify', 'sourceVisibility', 'filter'] },
  { title: 'Ses', types: ['mute', 'volume', 'volumeStep', 'monitor'] },
  { title: 'Ses efektleri ve slaytlar', types: ['media'] },
  { title: 'Akıllı tuşlar', types: ['timer', 'counter'] },
  { title: 'Bilgisayar (StudioHub)', types: ['pcSlide', 'pcFocus', 'pcAppAudio', 'pcKeys', 'pcMedia', 'pcVolume', 'pcLaunch', 'pcUrl', 'pcText'] },
  { title: 'Diğer', types: ['hotkey', 'delay', 'page'] },
];

type Meta = { label: string; icon: string; hint?: string; create: () => DeckAction };

export const ACTION_META: Record<DeckActionType, Meta> = {
  record: { label: 'Kayıt', icon: 'radio-button-on', create: () => ({ type: 'record', mode: 'toggle' }) },
  recordPause: {
    label: 'Kaydı duraklat',
    icon: 'pause',
    create: () => ({ type: 'recordPause', mode: 'toggle' }),
  },
  stream: { label: 'Yayın', icon: 'radio', create: () => ({ type: 'stream', mode: 'toggle' }) },
  chapter: {
    label: 'Kayda işaret koy',
    icon: 'bookmark',
    hint: 'OBS 30.2+ ve Hybrid MP4 kayıt biçimi gerekir',
    create: () => ({ type: 'chapter' }),
  },
  screenshot: {
    label: 'Ekran görüntüsü al',
    icon: 'camera',
    hint: 'Yayındaki sahnenin (ya da seçilen kaynağın) görüntüsünü OBS kayıt klasörüne PNG kaydeder',
    create: () => ({ type: 'screenshot' }),
  },
  replaySave: {
    label: 'Son anı kaydet (Replay)',
    icon: 'refresh-circle',
    hint: 'OBS ayarlarında Replay Buffer açık olmalı',
    create: () => ({ type: 'replaySave' }),
  },
  replayBuffer: {
    label: 'Replay Buffer aç/kapat',
    icon: 'timer',
    create: () => ({ type: 'replayBuffer', mode: 'toggle' }),
  },
  virtualCam: {
    label: 'Sanal kamera',
    icon: 'videocam',
    create: () => ({ type: 'virtualCam', mode: 'toggle' }),
  },
  scene: { label: 'Sahneye geç', icon: 'albums', create: () => ({ type: 'scene', scene: '' }) },
  previewScene: {
    label: 'Önizlemeye al (Studio)',
    icon: 'eye',
    create: () => ({ type: 'previewScene', scene: '' }),
  },
  studioTransition: {
    label: 'Önizlemeyi yayına al',
    icon: 'swap-horizontal',
    hint: 'Studio Mode açıkken çalışır',
    create: () => ({ type: 'studioTransition' }),
  },
  studioMode: {
    label: 'Studio Mode',
    icon: 'tablet-landscape',
    create: () => ({ type: 'studioMode', mode: 'toggle' }),
  },
  transition: {
    label: 'Geçiş türünü seç',
    icon: 'git-compare',
    create: () => ({ type: 'transition', name: '' }),
  },
  profile: {
    label: 'OBS profili değiştir',
    icon: 'person',
    hint: 'Yayın / kayıt profilleri arasında geçiş yapar',
    create: () => ({ type: 'profile', name: '' }),
  },
  sceneCollection: {
    label: 'Sahne koleksiyonu değiştir',
    icon: 'folder-open',
    hint: 'OBS sahne koleksiyonunu değiştirir',
    create: () => ({ type: 'sceneCollection', name: '' }),
  },
  notify: {
    label: 'Ekrana yazı göster',
    icon: 'notifications',
    hint: 'Yayında birkaç saniyelik bildirim; "Basınca yazı sor" ile anlık metin yazılabilir',
    create: () => ({ type: 'notify', text: '', seconds: 5 }),
  },
  sourceVisibility: {
    label: 'Kaynağı göster/gizle',
    icon: 'layers',
    hint: 'Logo, alt yazı, kamera gibi',
    create: () => ({ type: 'sourceVisibility', scene: '', source: '', mode: 'toggle' }),
  },
  filter: {
    label: 'Filtreyi aç/kapat',
    icon: 'color-filter',
    hint: 'Blur, renk düzeltme, chroma key',
    create: () => ({ type: 'filter', source: '', filter: '', mode: 'toggle' }),
  },
  mute: { label: 'Sesi kapat/aç', icon: 'mic', create: () => ({ type: 'mute', input: '', mode: 'toggle' }) },
  volume: {
    label: 'Ses seviyesi ayarla',
    icon: 'volume-medium',
    create: () => ({ type: 'volume', input: '', db: 0 }),
  },
  volumeStep: {
    label: 'Sesi artır / azalt (dB)',
    icon: 'volume-high',
    hint: 'OBS kaynağının mevcut düzeyini göreceli olarak değiştirir (ör. +3 dB / -3 dB)',
    create: () => ({ type: 'volumeStep', input: '', deltaDb: 3 }),
  },
  monitor: {
    label: 'Ses monitörleme',
    icon: 'headset',
    hint: 'OBS kaynağını kulaklıktan dinlemeyi açıp kapatır',
    create: () => ({ type: 'monitor', input: '', mode: 'toggle' }),
  },
  media: {
    label: 'Medya kontrolü',
    icon: 'musical-notes',
    hint: 'Ses efekti için Media Source, slayt için Image Slide Show',
    create: () => ({ type: 'media', input: '', mode: 'restart' }),
  },
  timer: {
    label: 'Geri sayım / Kronometre',
    icon: 'timer',
    hint: 'Dokun başlat/duraklat, uzun bas sıfırla. İstersen OBS metin kaynağına canlı yazar.',
    create: () => ({ type: 'timer', mode: 'countdown', seconds: 300 }),
  },
  counter: {
    label: 'Sayaç',
    icon: 'flag',
    hint: 'Dokun artır, uzun bas sıfırla. İstersen OBS metin kaynağına canlı yazar.',
    create: () => ({ type: 'counter', step: 1 }),
  },
  hotkey: {
    label: 'OBS kısayolunu tetikle',
    icon: 'keypad',
    create: () => ({ type: 'hotkey', name: '' }),
  },
  delay: { label: 'Bekle', icon: 'hourglass', create: () => ({ type: 'delay', ms: 500 }) },
  page: { label: 'Sayfaya git', icon: 'documents', create: () => ({ type: 'page', pageId: '' }) },
  pcSlide: {
    label: 'Sunum kontrolü',
    icon: 'easel',
    hint: 'PowerPoint açıksa onu, değilse öndeki pencereyi (tarayıcıda slayt, PDF) yönetir',
    create: () => ({ type: 'pcSlide', dir: 'next' }),
  },
  pcFocus: {
    label: 'Pencereye geç (odaklan)',
    icon: 'browsers',
    hint: 'Açık bir uygulamayı tek dokunuşla öne getirir (Unity, PowerPoint, Chrome…)',
    create: () => ({ type: 'pcFocus', query: '' }),
  },
  pcAppAudio: {
    label: 'Uygulama sesi (Windows)',
    icon: 'headset',
    hint: 'Spotify, Discord, Chrome gibi tek bir uygulamanın Windows sesini yönetir',
    create: () => ({ type: 'pcAppAudio', app: '', mode: 'toggleMute' }),
  },
  pcKeys: {
    label: 'Klavye kısayolu',
    icon: 'keypad',
    hint: 'Bilgisayarda öndeki uygulamaya tuş gönderir, ör. Ctrl+Shift+M',
    create: () => ({ type: 'pcKeys', keys: '' }),
  },
  pcMedia: {
    label: 'Müzik ve video',
    icon: 'play-skip-forward',
    hint: 'Spotify, YouTube gibi uygulamalar için medya tuşları',
    create: () => ({ type: 'pcMedia', key: 'playPause' }),
  },
  pcVolume: {
    label: 'Bilgisayar sesi',
    icon: 'volume-high',
    hint: 'Windows ana ses düzeyi',
    create: () => ({ type: 'pcVolume', mode: 'up', value: 5 }),
  },
  pcLaunch: {
    label: 'Uygulama ya da dosya aç',
    icon: 'open',
    create: () => ({ type: 'pcLaunch', path: '' }),
  },
  pcUrl: { label: 'Web sayfası aç', icon: 'globe', create: () => ({ type: 'pcUrl', url: 'https://' }) },
  pcText: {
    label: 'Metin yaz',
    icon: 'text',
    hint: 'Hazır mesajlar, e-posta imzası, sohbet cevapları',
    create: () => ({ type: 'pcText', text: '' }),
  },
};

export const MONITOR_LABELS: Record<string, string> = {
  toggle: 'Monitör aç/kapat',
  none: 'Monitör kapalı',
  monitorOnly: 'Yalnız kulaklık',
  both: 'Kulaklık ve yayın',
};

export const PC_SLIDE_LABELS: Record<string, string> = {
  next: 'Sonraki slayt',
  previous: 'Önceki slayt',
  first: 'İlk slayt',
  last: 'Son slayt',
  start: 'Sunumu başlat',
  end: 'Sunumu bitir',
  black: 'Siyah ekran',
};

export const PC_MEDIA_LABELS: Record<string, string> = {
  playPause: 'Oynat/duraklat',
  next: 'Sonraki parça',
  previous: 'Önceki parça',
  stop: 'Durdur',
};

export const PC_VOLUME_LABELS: Record<string, string> = {
  up: 'Sesi artır',
  down: 'Sesi azalt',
  set: 'Düzeye ayarla',
  toggleMute: 'Sessiz aç/kapat',
  mute: 'Sessize al',
  unmute: 'Sesi aç',
};

export const MODE_LABELS: Record<string, string> = {
  toggle: 'Aç/kapat',
  start: 'Başlat',
  stop: 'Durdur',
  pause: 'Duraklat',
  resume: 'Devam ettir',
  on: 'Aç',
  off: 'Kapat',
  restart: 'Baştan oynat',
  playPause: 'Oynat/duraklat',
  next: 'Sonraki',
  previous: 'Önceki',
};

export const SPECIAL_INPUT_LABELS: Record<string, string> = {
  $mic1: 'Mikrofon (OBS varsayılanı)',
  $mic2: 'Mikrofon 2 (OBS varsayılanı)',
  $desktop1: 'Masaüstü sesi (OBS varsayılanı)',
  $desktop2: 'Masaüstü sesi 2 (OBS varsayılanı)',
};

export const inputLabel = (name: string) => (isSpecialToken(name) ? SPECIAL_INPUT_LABELS[name] : name);

/** Eylem satırında gösterilen kısa açıklama. */
export function describeAction(a: DeckAction, pageName: (id: string) => string): string {
  const m = (mode: string) => MODE_LABELS[mode] ?? mode;
  const missing = '— seçilmedi —';
  switch (a.type) {
    case 'scene':
      return `Sahne: ${a.scene || missing}`;
    case 'previewScene':
      return `Önizleme: ${a.scene || missing}`;
    case 'record':
      return `Kayıt: ${m(a.mode)}`;
    case 'recordPause':
      return `Kayıt duraklatma: ${m(a.mode)}`;
    case 'stream':
      return `Yayın: ${m(a.mode)}`;
    case 'mute':
      return `${a.input ? inputLabel(a.input) : missing}: ${a.mode === 'on' ? 'Sustur' : a.mode === 'off' ? 'Sesi aç' : 'Sustur/aç'}`;
    case 'volume':
      return `${a.input ? inputLabel(a.input) : missing}: ${a.db} dB`;
    case 'volumeStep':
      return `${a.input ? inputLabel(a.input) : missing}: ${a.deltaDb >= 0 ? '+' : ''}${a.deltaDb} dB`;
    case 'monitor':
      return `${a.input ? inputLabel(a.input) : missing}: ${MONITOR_LABELS[a.mode] ?? a.mode}`;
    case 'sourceVisibility':
      return `${a.source || missing} (${a.scene || missing}): ${m(a.mode)}`;
    case 'filter':
      return `${a.filter || missing} @ ${a.source || missing}: ${m(a.mode)}`;
    case 'transition':
      return `Geçiş: ${a.name || missing}${a.durationMs ? ` · ${a.durationMs} ms` : ''}`;
    case 'studioTransition':
      return 'Önizlemeyi yayına al';
    case 'studioMode':
      return `Studio Mode: ${m(a.mode)}`;
    case 'profile':
      return `OBS profili: ${a.name || missing}`;
    case 'sceneCollection':
      return `Koleksiyon: ${a.name || missing}`;
    case 'screenshot':
      return `Ekran görüntüsü${a.source ? `: ${a.source}` : ' (yayındaki sahne)'}`;
    case 'media':
      return `${a.input || missing}: ${m(a.mode)}`;
    case 'notify':
      return a.prompt
        ? `Anlık bildirim (basınca sor) · ${a.seconds} sn`
        : `Bildirim: ${a.text ? (a.text.length > 28 ? a.text.slice(0, 28) + '…' : a.text) : missing} · ${a.seconds} sn`;
    case 'timer':
      return a.mode === 'countdown'
        ? `Geri sayım: ${Math.floor((a.seconds ?? 300) / 60)} dk ${(a.seconds ?? 300) % 60 ? `${(a.seconds ?? 300) % 60} sn` : ''}`.trim() +
            (a.obsSource ? ` → ${a.obsSource}` : '')
        : `Kronometre${a.obsSource ? ` → ${a.obsSource}` : ''}`;
    case 'counter':
      return `Sayaç (${(a.step ?? 1) >= 0 ? '+' : ''}${a.step ?? 1})${a.obsSource ? ` → ${a.obsSource}` : ''}`;
    case 'replayBuffer':
      return `Replay Buffer: ${m(a.mode)}`;
    case 'replaySave':
      return 'Replay kaydet';
    case 'chapter':
      return `İşaret koy${a.name ? `: ${a.name}` : ''}`;
    case 'virtualCam':
      return `Sanal kamera: ${m(a.mode)}`;
    case 'hotkey':
      return `Kısayol: ${a.name || missing}`;
    case 'delay':
      return `Bekle ${a.ms} ms`;
    case 'page':
      return `Sayfa: ${a.pageId ? pageName(a.pageId) : missing}`;
    case 'pcKeys':
      return `Kısayol: ${a.keys || missing}`;
    case 'pcText':
      return `Yaz: ${a.text ? (a.text.length > 28 ? a.text.slice(0, 28) + '…' : a.text) : missing}`;
    case 'pcLaunch':
      return `Aç: ${a.path ? a.path.split(/[\\/]/).pop() : missing}`;
    case 'pcUrl':
      return `Web: ${a.url.replace(/^https?:\/\//, '') || missing}`;
    case 'pcMedia':
      return PC_MEDIA_LABELS[a.key] ?? a.key;
    case 'pcVolume':
      return a.mode === 'set' ? `Ses %${a.value ?? 50}` : a.mode === 'up' || a.mode === 'down' ? `${PC_VOLUME_LABELS[a.mode]} (%${a.value ?? 5})` : PC_VOLUME_LABELS[a.mode];
    case 'pcSlide':
      return PC_SLIDE_LABELS[a.dir] ?? a.dir;
    case 'pcFocus':
      return `Pencereye geç: ${a.query || missing}`;
    case 'pcAppAudio':
      return `${a.app || missing}: ${a.mode === 'set' ? `%${a.value ?? 50}` : PC_VOLUME_LABELS[a.mode] ?? a.mode}`;
  }
}

/** Ayarlanmamış alan varsa true döner; butonda uyarı simgesi gösterilir. */
export function actionIncomplete(a: DeckAction): boolean {
  switch (a.type) {
    case 'scene':
    case 'previewScene':
      return !a.scene;
    case 'mute':
    case 'volume':
    case 'volumeStep':
    case 'monitor':
    case 'media':
      return !a.input;
    case 'sourceVisibility':
      return !a.scene || !a.source;
    case 'filter':
      return !a.source || !a.filter;
    case 'transition':
    case 'profile':
    case 'sceneCollection':
    case 'hotkey':
      return !a.name;
    case 'page':
      return !a.pageId;
    case 'notify':
      return !a.prompt && !a.text;
    case 'pcKeys':
      return !a.keys.trim();
    case 'pcText':
      return !a.text;
    case 'pcLaunch':
      return !a.path.trim();
    case 'pcUrl':
      return !/^https?:\/\/.+/.test(a.url);
    case 'pcFocus':
      return !a.query.trim();
    case 'pcAppAudio':
      return !a.app.trim();
    default:
      return false;
  }
}

export const buttonIncomplete = (b: DeckButton) =>
  !b.spacer && (b.actions.some(actionIncomplete) || !!b.longPressActions?.some(actionIncomplete));

/** Buton düzenleyicide seçilebilir ikonlar (Ionicons). */
export const ICONS = [
  'radio-button-on', 'pause', 'play', 'stop', 'radio', 'videocam', 'videocam-off', 'camera',
  'mic', 'mic-off', 'volume-high', 'volume-mute', 'headset', 'musical-notes', 'musical-note', 'megaphone',
  'albums', 'layers', 'image', 'images', 'tv', 'desktop', 'laptop', 'tablet-landscape',
  'eye', 'eye-off', 'color-filter', 'color-palette', 'sparkles', 'flash', 'contrast', 'sunny',
  'swap-horizontal', 'git-compare', 'shuffle', 'repeat', 'refresh-circle', 'timer', 'hourglass', 'alarm',
  'bookmark', 'flag', 'star', 'heart', 'thumbs-up', 'happy', 'chatbubbles', 'text',
  'arrow-forward', 'arrow-back', 'chevron-forward', 'chevron-back', 'home', 'documents', 'keypad', 'game-controller',
  'cafe', 'moon', 'hand-left', 'notifications', 'code-slash', 'terminal', 'globe', 'logo-youtube',
  'easel', 'play-skip-forward', 'play-skip-back', 'volume-low', 'open', 'mail', 'cut', 'copy',
] as const;
