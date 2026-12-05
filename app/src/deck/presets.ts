import { buttonColors } from '../theme';
import { defaultProfile } from './defaults';
import { newId, OBS_NAMES, type DeckButton, type DeckProfile } from './model';

const btn = (b: Omit<DeckButton, 'id'>): DeckButton => ({ id: newId(), ...b });

export interface DeckPreset {
  id: 'stream' | 'lesson' | 'gaming';
  name: string;
  description: string;
  icon: string;
  create: () => DeckProfile;
}

/**
 * Kullanıma hazır desteler: yeni profil olarak eklenir ya da mevcut destenin yerine yüklenir.
 * Her biri 5 veya daha az sekmeyle sade kalır (K-025).
 */
export const DECK_PRESETS: DeckPreset[] = [
  {
    id: 'stream',
    name: 'Yayın (Varsayılan)',
    description: 'Kayıt, yayın, ses, sahneler, efektler, mikser ve bilgisayar kontrolü.',
    icon: 'radio',
    create: () => ({ ...defaultProfile(), id: newId(), name: 'Yayın' }),
  },
  {
    id: 'lesson',
    name: 'Ders ve Sunum',
    description: 'Slayt kontrolü, ara geri sayımı, pencere geçişi ve kayıt odaklı sade düzen.',
    icon: 'easel',
    create: lessonProfile,
  },
  {
    id: 'gaming',
    name: 'Oyun ve Kayıt',
    description: 'Replay, ekran görüntüsü, sayaç, kronometre ve Discord/Spotify kontrolleri.',
    icon: 'game-controller',
    create: gamingProfile,
  },
];

function lessonProfile(): DeckProfile {
  const homeId = newId();
  const scenesId = newId();
  const mixerId = newId();
  const pcId = newId();

  return {
    id: newId(),
    version: 1,
    name: 'Ders ve Sunum',
    autoScenesPageId: scenesId,
    pages: [
      {
        id: homeId,
        name: 'Ders',
        icon: 'easel',
        cols: 2,
        rows: 4,
        buttons: [
          btn({ label: 'Kayıt', icon: 'radio-button-on', color: '#C0283A', actions: [{ type: 'record', mode: 'toggle' }] }),
          btn({ label: 'Kaydı duraklat', icon: 'pause', color: '#B07A12', actions: [{ type: 'recordPause', mode: 'toggle' }] }),
          btn({ label: 'Mikrofon', icon: 'mic', color: buttonColors[0], actions: [{ type: 'mute', input: '$mic1', mode: 'toggle' }] }),
          btn({ label: 'Masaüstü sesi', icon: 'volume-high', color: buttonColors[0], actions: [{ type: 'mute', input: '$desktop1', mode: 'toggle' }] }),
          btn({ label: 'Önceki slayt', icon: 'chevron-back', color: '#0F7891', actions: [{ type: 'pcSlide', dir: 'previous' }] }),
          btn({ label: 'Sonraki slayt', icon: 'chevron-forward', color: '#1A3FA6', actions: [{ type: 'pcSlide', dir: 'next' }] }),
          btn({ label: 'Siyah ekran', icon: 'moon', color: '#3A4660', actions: [{ type: 'pcSlide', dir: 'black' }] }),
          btn({
            label: '5 dk ara',
            icon: 'timer',
            color: '#6D3BE0',
            actions: [{ type: 'timer', mode: 'countdown', seconds: 300, obsSource: OBS_NAMES.notify, format: 'Ara: {t}', doneText: '' }],
          }),
        ],
      },
      {
        id: scenesId,
        name: 'Sahneler',
        icon: 'albums',
        cols: 3,
        rows: 4,
        buttons: [btn({ label: 'Stüdyo modu', icon: 'tablet-landscape', color: '#3A4660', actions: [{ type: 'studioMode', mode: 'toggle' }] })],
      },
      { id: mixerId, name: 'Mikser', icon: 'options', kind: 'mixer', cols: 3, rows: 4, buttons: [] },
      {
        id: pcId,
        name: 'Bilgisayar',
        icon: 'desktop',
        cols: 3,
        rows: 4,
        buttons: [
          btn({ label: 'Sunumu başlat', icon: 'easel', color: '#1A3FA6', actions: [{ type: 'pcSlide', dir: 'start' }] }),
          btn({ label: 'Sunumu bitir', icon: 'stop', color: '#C0283A', actions: [{ type: 'pcSlide', dir: 'end' }] }),
          btn({ label: 'Anlık bildirim', icon: 'notifications', color: '#C4501A', showState: false, actions: [{ type: 'notify', text: '', seconds: 6, prompt: true }] }),
          btn({ label: 'PowerPoint', icon: 'easel', color: '#C4501A', actions: [{ type: 'pcFocus', query: 'POWERPNT' }] }),
          btn({ label: 'Unity', icon: 'game-controller', color: '#6D3BE0', actions: [{ type: 'pcFocus', query: 'Unity' }] }),
          btn({ label: 'Tarayıcı', icon: 'globe', color: '#0F7891', actions: [{ type: 'pcFocus', query: 'chrome' }] }),
          btn({ label: 'Ses −', icon: 'volume-low', color: buttonColors[0], actions: [{ type: 'pcVolume', mode: 'down', value: 5 }] }),
          btn({ label: 'Sessiz', icon: 'volume-mute', color: '#C0283A', actions: [{ type: 'pcVolume', mode: 'toggleMute' }] }),
          btn({ label: 'Ses +', icon: 'volume-high', color: buttonColors[0], actions: [{ type: 'pcVolume', mode: 'up', value: 5 }] }),
          btn({ label: 'Ekran alıntısı', icon: 'cut', color: '#3A4660', actions: [{ type: 'pcKeys', keys: 'Win+Shift+S' }] }),
          btn({ label: 'İşaret koy', icon: 'bookmark', color: '#16834A', actions: [{ type: 'chapter' }] }),
          btn({ label: 'Ekran görüntüsü', icon: 'camera', color: '#0E8072', actions: [{ type: 'screenshot' }] }),
        ],
      },
    ],
  };
}

function gamingProfile(): DeckProfile {
  const homeId = newId();
  const scenesId = newId();
  const sfxId = newId();
  const mixerId = newId();
  const pcId = newId();

  return {
    id: newId(),
    version: 1,
    name: 'Oyun ve Kayıt',
    autoScenesPageId: scenesId,
    autoSfxPageId: sfxId,
    pages: [
      {
        id: homeId,
        name: 'Oyun',
        icon: 'game-controller',
        cols: 2,
        rows: 4,
        buttons: [
          btn({ label: 'Kayıt', icon: 'radio-button-on', color: '#C0283A', actions: [{ type: 'record', mode: 'toggle' }] }),
          btn({ label: 'Yayın', icon: 'radio', color: '#B8236B', confirm: true, actions: [{ type: 'stream', mode: 'toggle' }] }),
          btn({
            label: 'Mikrofon',
            icon: 'mic',
            color: buttonColors[0],
            actions: [{ type: 'mute', input: '$mic1', mode: 'toggle' }],
            longPressActions: [{ type: 'monitor', input: '$mic1', mode: 'toggle' }],
          }),
          btn({ label: 'Replay kaydet', icon: 'refresh-circle', color: '#0F7891', actions: [{ type: 'replaySave' }] }),
          btn({ label: 'İşaret koy', icon: 'bookmark', color: '#1A3FA6', actions: [{ type: 'chapter' }] }),
          btn({ label: 'Ekran görüntüsü', icon: 'camera', color: '#0E8072', actions: [{ type: 'screenshot' }] }),
          btn({
            label: 'Sayaç',
            icon: 'flag',
            color: '#C4501A',
            actions: [{ type: 'counter', step: 1, obsSource: OBS_NAMES.notify, format: 'Sayaç: {n}' }],
          }),
          btn({
            label: 'Kronometre',
            icon: 'hourglass',
            color: '#6D3BE0',
            actions: [{ type: 'timer', mode: 'stopwatch' }],
          }),
        ],
      },
      {
        id: scenesId,
        name: 'Sahneler',
        icon: 'albums',
        cols: 3,
        rows: 4,
        buttons: [btn({ label: 'Stüdyo modu', icon: 'tablet-landscape', color: '#3A4660', actions: [{ type: 'studioMode', mode: 'toggle' }] })],
      },
      { id: sfxId, name: 'Efektler', icon: 'musical-notes', cols: 3, rows: 4, buttons: [] },
      { id: mixerId, name: 'Mikser', icon: 'options', kind: 'mixer', cols: 3, rows: 4, buttons: [] },
      {
        id: pcId,
        name: 'Bilgisayar',
        icon: 'desktop',
        cols: 3,
        rows: 4,
        buttons: [
          btn({ label: 'Discord sustur', icon: 'headset', color: '#6D3BE0', actions: [{ type: 'pcAppAudio', app: 'Discord', mode: 'toggleMute' }] }),
          btn({ label: 'Spotify oynat', icon: 'play', color: '#16834A', actions: [{ type: 'pcMedia', key: 'playPause' }] }),
          btn({ label: 'Spotify sustur', icon: 'musical-note', color: '#0E8072', actions: [{ type: 'pcAppAudio', app: 'Spotify', mode: 'toggleMute' }] }),
          btn({ label: 'Önceki parça', icon: 'play-skip-back', color: '#16834A', actions: [{ type: 'pcMedia', key: 'previous' }] }),
          btn({ label: 'Sonraki parça', icon: 'play-skip-forward', color: '#16834A', actions: [{ type: 'pcMedia', key: 'next' }] }),
          btn({ label: 'Anlık bildirim', icon: 'notifications', color: '#C4501A', showState: false, actions: [{ type: 'notify', text: '', seconds: 5, prompt: true }] }),
          btn({ label: 'Ses −', icon: 'volume-low', color: buttonColors[0], actions: [{ type: 'pcVolume', mode: 'down', value: 5 }] }),
          btn({ label: 'Sessiz', icon: 'volume-mute', color: '#C0283A', actions: [{ type: 'pcVolume', mode: 'toggleMute' }] }),
          btn({ label: 'Ses +', icon: 'volume-high', color: buttonColors[0], actions: [{ type: 'pcVolume', mode: 'up', value: 5 }] }),
          btn({ label: 'Ekran alıntısı', icon: 'cut', color: '#3A4660', actions: [{ type: 'pcKeys', keys: 'Win+Shift+S' }] }),
          btn({ label: 'Masaüstü', icon: 'desktop', color: '#3A4660', actions: [{ type: 'pcKeys', keys: 'Win+D' }] }),
        ],
      },
    ],
  };
}
