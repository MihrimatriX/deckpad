import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DeckProfile } from '../deck/model';
import { deckKey, deckSyncStep, useDeck, validateProfile } from '../deck/store';
import { useSettings } from '../settings';
import { toast } from '../components/ui';
import { hubClient, useHub } from './client';

/**
 * Tuş düzenini StudioHub üzerinden eşitler.
 * Bağlanınca (`align`) iki taraf son eşitlenen düzenle karşılaştırılır: yalnız bu cihaz değiştiyse gönderilir,
 * bilgisayardaki değiştiyse o yüklenir; bu cihazda gönderilmemiş düzenleme varsa kopya profil olarak saklanır.
 * Sonra her değişiklik iki yöne akar.
 */
const KEY = 'deckpad.sync.v1';

let started = false;
let applyingRemote = false;
let pendingRemotePull = false;
let pushTimer: ReturnType<typeof setTimeout> | undefined;

/** Son eşitlemede iki tarafta da bulunan düzen (`deckKey`). Uygulama kapansa da saklanır. */
let base: string | undefined;
/** Kullanıcının düzenlediği ama bilgisayara henüz gitmemiş profiller. Uygulama kapansa da saklanır. */
let unsynced: string[] = [];
/** Bu bağlantıda iki taraf eşitlendi mi. Eşitlenmeden gönderilmez: bilgisayardaki yeni düzen ezilebilir. */
let aligned = false;
let ready: Promise<void> = Promise.resolve();

const enabled = () => useSettings.getState().deckSync && useHub.getState().status === 'connected';

async function loadState() {
  try {
    const stored = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}');
    if (typeof stored.base === 'string') base ??= stored.base;
    if (Array.isArray(stored.unsynced)) unsynced = [...new Set([...stored.unsynced, ...unsynced])];
  } catch {}
}

const saveState = () => {
  AsyncStorage.setItem(KEY, JSON.stringify({ base, unsynced })).catch(() => {});
};

/** `p` artık iki tarafta da aynı. */
function markSynced(p: DeckProfile) {
  base = deckKey(p);
  aligned = true;
  const { profiles } = useDeck.getState();
  // Silinen profiller listeden düşer; gönderilirken yeniden düzenlenen profilin işareti kalır.
  unsynced = unsynced.filter((id) => {
    const now = profiles.find((x) => x.id === id);
    return now && !(id === p.id && deckKey(now) === base);
  });
  saveState();
}

/** Bilgisayardaki ham düzeni doğrular. Kimliksiz eski düzen aktif profilin kimliğini alır (onun yerine yazılır). */
function readHub(deck: unknown): { incoming: DeckProfile; hasId: boolean } {
  const rawId = (deck as { id?: unknown }).id;
  const hasId = typeof rawId === 'string' && !!rawId;
  const incoming = validateProfile(deck);
  return { hasId, incoming: hasId ? incoming : { ...incoming, id: useDeck.getState().activeProfileId } };
}

function applyHub(deck: unknown): 'pulled' | 'same' {
  const store = useDeck.getState();
  const { incoming, hasId } = readHub(deck);
  const local = deckKey(store.profile);
  if (deckKey(incoming) === local) {
    markSynced(store.profile);
    return 'same';
  }
  // Düzenlenip geri alınmışsa saklanacak bir şey yok.
  const edited = local === base ? unsynced.filter((id) => id !== store.activeProfileId) : unsynced;
  let kept: string | undefined;
  applyingRemote = true;
  try {
    kept = store.applyHubDeck(incoming, hasId, edited);
  } finally {
    applyingRemote = false;
  }
  markSynced(useDeck.getState().profile);
  if (kept) toast(`Bilgisayardaki düzen yüklendi. Buradaki düzenlemen "${kept}" profilinde duruyor.`);
  return 'pulled';
}

/** Bilgisayardaki düzeni yükler (kullanıcı istediğinde ya da başka cihaz kaydettiğinde). */
export async function pullDeck(seedIfEmpty: boolean): Promise<'pulled' | 'same' | 'seeded' | 'empty'> {
  await ready;
  const { deck } = await hubClient.getDeck();
  if (deck != null) return applyHub(deck);
  if (!seedIfEmpty) return 'empty';
  await pushDeck();
  return 'seeded';
}

export async function pushDeck() {
  const profile = useDeck.getState().profile;
  await hubClient.putDeck(profile);
  markSynced(profile);
}

async function alignOnce() {
  await ready;
  const { deck } = await hubClient.getDeck();
  // Yanıt beklenirken düzenlemeye başlandıysa dokunma; düzenleme bitince yeniden denenir.
  if (useDeck.getState().editing) return;
  if (deck != null) {
    const step = deckSyncStep(deckKey(readHub(deck).incoming), deckKey(useDeck.getState().profile), base);
    if (step !== 'push') {
      applyHub(deck);
      return;
    }
  }
  await pushDeck();
}

let aligning: Promise<void> | undefined;
/** Bağlanınca (ya da ertelenen değişiklik için) iki tarafı eşitler. Aynı anda tek eşitleme çalışır. */
function align() {
  aligning ??= alignOnce()
    .catch((e) => toast(e?.message ?? 'Düzen eşitlenemedi', 'error'))
    .finally(() => {
      aligning = undefined;
    });
}

export function startDeckSync() {
  if (started) return;
  started = true;
  ready = loadState();

  useSettings.subscribe((s, prev) => {
    if (s.deckSync === prev.deckSync) return;
    // Eşitleme açılıp kapanınca eski ortak düzen geçersiz: açınca bilgisayardaki esas alınır (ayardaki açıklama).
    base = undefined;
    unsynced = [];
    aligned = false;
    saveState();
  });

  useHub.subscribe((s, prev) => {
    if (s.status !== 'connected' || prev.status === 'connected') return;
    aligned = false;
    // Düzenlerken bağlantı kopup gelirse yarım çalışmaya dokunulmaz; düzenleme bitince eşitlenir.
    if (useSettings.getState().deckSync && !useDeck.getState().editing) align();
  });

  hubClient.onDeckChanged(() => {
    if (!enabled()) return;
    // Düzenleme sırasında uzaktan gelen değişiklik açık çalışmayı ezmesin; düzenleme bitince çekilir.
    if (useDeck.getState().editing) {
      pendingRemotePull = true;
      return;
    }
    if (!aligned) align();
    else pullDeck(false).catch(() => {});
  });

  useDeck.subscribe((s, prev) => {
    if (applyingRemote) return;
    if (s.userEdits !== prev.userEdits && useSettings.getState().deckSync && !unsynced.includes(s.activeProfileId)) {
      unsynced = [...unsynced, s.activeProfileId];
      saveState();
    }
    if (s.profile === prev.profile) {
      // Düzenleme bitti: ertelenen eşitleme varsa şimdi yapılır.
      if (!s.editing && prev.editing && (pendingRemotePull || !aligned) && enabled()) {
        pendingRemotePull = false;
        align();
      }
      return;
    }
    if (!enabled()) return;
    pendingRemotePull = false;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      if (!enabled()) return;
      const { profile, editing } = useDeck.getState();
      if (!aligned) {
        if (!editing) align();
        return;
      }
      if (deckKey(profile) === base) {
        // Düzenlenip geri alındı: gönderilecek bir şey yok.
        markSynced(profile);
        return;
      }
      pushDeck().catch((e) => toast(e?.message ?? 'Düzen bilgisayara gönderilemedi', 'error'));
    }, 700);
  });
}
