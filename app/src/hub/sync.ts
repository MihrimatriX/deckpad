import { useDeck, validateProfile } from '../deck/store';
import { useSettings } from '../settings';
import { toast } from '../components/ui';
import { hubClient, useHub } from './client';

/**
 * Tuş düzenini StudioHub üzerinden eşitler. Bilgisayardaki düzen esas alınır:
 * bağlanınca oradaki düzen yüklenir (yoksa bu cihazınki gönderilir), sonra her değişiklik iki yöne akar.
 */
let started = false;
let applyingRemote = false;
let pendingRemotePull = false;
let pushTimer: ReturnType<typeof setTimeout> | undefined;
let lastJson = '';

const enabled = () => useSettings.getState().deckSync && useHub.getState().status === 'connected';

export async function pullDeck(seedIfEmpty: boolean): Promise<'pulled' | 'same' | 'seeded' | 'empty'> {
  const { deck } = await hubClient.getDeck();
  if (deck == null) {
    if (!seedIfEmpty) return 'empty';
    await pushDeck();
    return 'seeded';
  }
  const profile = validateProfile(deck);
  const json = JSON.stringify(profile);
  if (json === JSON.stringify(useDeck.getState().profile)) {
    lastJson = json;
    return 'same';
  }
  applyingRemote = true;
  try {
    const rawId = (deck as { id?: unknown }).id;
    useDeck.getState().applyHubDeck(profile, typeof rawId === 'string' && !!rawId);
    lastJson = json;
  } finally {
    applyingRemote = false;
  }
  return 'pulled';
}

export async function pushDeck() {
  const profile = useDeck.getState().profile;
  await hubClient.putDeck(profile);
  lastJson = JSON.stringify(profile);
}

export function startDeckSync() {
  if (started) return;
  started = true;

  useHub.subscribe((s, prev) => {
    if (s.status === 'connected' && prev.status !== 'connected' && useSettings.getState().deckSync) {
      // Düzenlerken bağlantı kopup gelirse bilgisayardaki düzen yarım çalışmayı ezmesin.
      if (useDeck.getState().editing) {
        pendingRemotePull = true;
        return;
      }
      pullDeck(true).catch((e) => toast(e?.message ?? 'Düzen eşitlenemedi', 'error'));
    }
  });

  hubClient.onDeckChanged(() => {
    if (!enabled()) return;
    // Düzenleme sırasında uzaktan gelen değişiklik açık çalışmayı ezmesin; düzenleme bitince çekilir.
    if (useDeck.getState().editing) {
      pendingRemotePull = true;
      return;
    }
    pullDeck(false).catch(() => {});
  });

  useDeck.subscribe((s, prev) => {
    // Düzenleme yeni kapandı ve yerel değişiklik yoksa bekleyen uzak düzeni çek.
    if (!s.editing && prev.editing && pendingRemotePull) {
      pendingRemotePull = false;
      if (enabled() && JSON.stringify(s.profile) === lastJson) {
        pullDeck(false).catch(() => {});
        return;
      }
    }
    if (applyingRemote || s.profile === prev.profile || !enabled()) return;
    pendingRemotePull = false;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      const json = JSON.stringify(useDeck.getState().profile);
      if (json === lastJson || !enabled()) return;
      pushDeck().catch((e) => toast(e?.message ?? 'Düzen bilgisayara gönderilemedi', 'error'));
    }, 700);
  });
}
