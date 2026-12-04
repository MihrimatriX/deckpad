import { buttonColors } from '../theme';
import { newId, OBS_NAMES, type DeckButton, type DeckPage, type DeckProfile } from './model';

const btn = (b: Omit<DeckButton, 'id'>): DeckButton => ({ id: newId(), ...b });

/**
 * Varsayılan deste: beş sayfa, alt sekmeye kaydırmadan sığar. Sayfalar arası geçiş yalnız alt sekmeden yapılır;
 * tuşlar yalnız iş yapar (sayfaya götüren tuş yok). Seyrek kullanılanlar (sanal kamera, OBS slayt gösterisi)
 * tuş düzenleyicide durur, varsayılan desteyi kalabalıklaştırmaz.
 */
export function defaultProfile(): DeckProfile {
  const scenesId = newId();
  const sfxId = newId();
  const pcId = newId();
  const homeId = newId();
  const mixerId = newId();

  // Ana sayfa: yayın sırasında en sık basılan sekiz tuş, iki sütunda büyük.
  const home: DeckPage = {
    id: homeId,
    name: 'Ana',
    icon: 'home',
    cols: 2,
    rows: 4,
    buttons: [
      btn({ label: 'Kayıt', icon: 'radio-button-on', color: '#C0283A', actions: [{ type: 'record', mode: 'toggle' }] }),
      btn({
        label: 'Yayın',
        icon: 'radio',
        color: '#B8236B',
        confirm: true,
        actions: [{ type: 'stream', mode: 'toggle' }],
      }),
      btn({ label: 'Mikrofon', icon: 'mic', color: buttonColors[0], actions: [{ type: 'mute', input: '$mic1', mode: 'toggle' }] }),
      btn({
        label: 'Masaüstü sesi',
        icon: 'volume-high',
        color: buttonColors[0],
        actions: [{ type: 'mute', input: '$desktop1', mode: 'toggle' }],
      }),
      btn({ label: 'Kaydı duraklat', icon: 'pause', color: '#B07A12', actions: [{ type: 'recordPause', mode: 'toggle' }] }),
      btn({ label: 'İşaret koy', icon: 'bookmark', color: '#1A3FA6', actions: [{ type: 'chapter' }] }),
      btn({
        label: 'Bildirim',
        icon: 'notifications',
        color: '#C4501A',
        showState: false,
        actions: [{ type: 'notify', text: 'Merhaba!', seconds: 5 }],
      }),
      btn({ label: 'Replay kaydet', icon: 'refresh-circle', color: '#0F7891', actions: [{ type: 'replaySave' }] }),
    ],
  };

  return {
    version: 1,
    name: 'Varsayılan',
    autoScenesPageId: scenesId,
    autoSfxPageId: sfxId,
    pages: [
      home,
      // Bağlanınca OBS'teki sahnelerle otomatik dolar. "Yayına al" üstteki canlı önizlemede durur.
      {
        id: scenesId,
        name: 'Sahneler',
        icon: 'albums',
        cols: 3,
        rows: 4,
        buttons: [btn({ label: 'Stüdyo modu', icon: 'tablet-landscape', color: '#3A4660', actions: [{ type: 'studioMode', mode: 'toggle' }] })],
      },
      // OBS'teki "Ses Efektleri" sahnesinin kaynaklarıyla otomatik dolar.
      { id: sfxId, name: 'Efektler', icon: 'musical-notes', cols: 3, rows: 4, buttons: [] },
      // OBS'teki ses kaynakları kaydırıcı olarak; tuş içermez.
      { id: mixerId, name: 'Mikser', icon: 'options', kind: 'mixer', cols: 3, rows: 4, buttons: [] },
      {
        // StudioHub ile eşleşince çalışır: sunum, medya, ses ve kısayollar. Satırlar konuya göre: sunum, medya, ses, araçlar.
        id: pcId,
        name: 'Bilgisayar',
        icon: 'desktop',
        cols: 3,
        rows: 4,
        buttons: [
          btn({ label: 'Önceki slayt', icon: 'chevron-back', color: '#0F7891', actions: [{ type: 'pcSlide', dir: 'previous' }] }),
          btn({ label: 'Sunumu başlat', icon: 'easel', color: '#1A3FA6', actions: [{ type: 'pcSlide', dir: 'start' }] }),
          btn({ label: 'Sonraki slayt', icon: 'chevron-forward', color: '#0F7891', actions: [{ type: 'pcSlide', dir: 'next' }] }),
          btn({ label: 'Siyah ekran', icon: 'moon', color: '#3A4660', actions: [{ type: 'pcSlide', dir: 'black' }] }),
          btn({ label: 'Oynat', icon: 'play', color: '#16834A', actions: [{ type: 'pcMedia', key: 'playPause' }] }),
          btn({ label: 'Sonraki parça', icon: 'play-skip-forward', color: '#16834A', actions: [{ type: 'pcMedia', key: 'next' }] }),
          btn({ label: 'Ses −', icon: 'volume-low', color: buttonColors[0], actions: [{ type: 'pcVolume', mode: 'down', value: 5 }] }),
          btn({ label: 'Sessiz', icon: 'volume-mute', color: '#C0283A', actions: [{ type: 'pcVolume', mode: 'toggleMute' }] }),
          btn({ label: 'Ses +', icon: 'volume-high', color: buttonColors[0], actions: [{ type: 'pcVolume', mode: 'up', value: 5 }] }),
          btn({ label: 'Ekran alıntısı', icon: 'cut', color: '#6D3BE0', actions: [{ type: 'pcKeys', keys: 'Win+Shift+S' }] }),
          btn({ label: 'Masaüstünü göster', icon: 'desktop', color: '#6D3BE0', actions: [{ type: 'pcKeys', keys: 'Win+D' }] }),
        ],
      },
    ],
  };
}

/** Tuş bir sahneye ya da ses efektine bağlıysa OBS'teki adını verir (otomatik sayfa eşitlemesi için). */
export const sceneOf = (b: DeckButton) => {
  const a = b.actions[0];
  return a?.type === 'scene' ? a.scene : undefined;
};
export const sfxOf = (b: DeckButton) => {
  const a = b.actions[0];
  return a?.type === 'media' ? a.input : undefined;
};

/** OBS'teki "Ses Efektleri" sahnesindeki kaynaklardan baştan oynatma tuşları üretir. */
export function sfxButtons(names: string[]): DeckButton[] {
  const colors = ['#6D3BE0', '#B8236B', '#C4501A', '#B07A12', '#0E8072', '#2457D6'];
  return [...names].sort((a, b) => a.localeCompare(b, 'tr')).map((name, i) =>
    btn({
      label: name,
      icon: 'musical-notes',
      color: colors[i % colors.length],
      showState: false,
      actions: [{ type: 'media', input: name, mode: 'restart' }],
    }),
  );
}

/** OBS'teki sahnelerden buton listesi üretir. Yardımcı "Ses Efektleri" sahnesi atlanır. */
export function sceneButtons(scenes: string[]): DeckButton[] {
  return scenes.filter((s) => s !== OBS_NAMES.sfxScene).map((scene, i) =>
    btn({
      label: scene,
      icon: 'albums',
      color: i % 2 ? '#1A3FA6' : '#1B2D55',
      actions: [{ type: 'scene', scene }],
    }),
  );
}

/** Ses kaynaklarından susturma butonları üretir. */
export function muteButtons(inputs: string[]): DeckButton[] {
  return inputs.map((input) =>
    btn({ label: input, icon: 'mic', color: buttonColors[0], actions: [{ type: 'mute', input, mode: 'toggle' }] }),
  );
}
