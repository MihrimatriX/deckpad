import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { defaultProfile } from './defaults';
import { newId, type DeckProfile } from './model';
import { mergeHubDeck, renameObsName, validateProfile } from './ops';

export * from './ops';

const LEGACY_KEY = 'deckpad.profile.v1';
const LIBRARY_KEY = 'deckpad.profiles.v2';
const MAX_HISTORY = 40;

interface StoredLibrary {
  activeId: string;
  profiles: DeckProfile[];
}

interface DeckStore {
  loaded: boolean;
  /** Kayıtlı tüm profiller (Yayın, Ders, Oyun…). */
  profiles: DeckProfile[];
  activeProfileId: string;
  /** Aktif profil (mevcut tüm seçiciler bunu okur). */
  profile: DeckProfile;
  pageId: string;
  editing: boolean;
  history: DeckProfile[];
  /** Kullanıcının aktif profildeki her değişikliğinde artar; OBS ve bilgisayar kaynaklı değişikliklerde artmaz (eşitleme bunu izler). */
  userEdits: number;
  load: () => Promise<void>;
  setPage: (id: string) => void;
  setEditing: (v: boolean) => void;
  /** Aktif profili değiştirir, geri alma geçmişine ekler ve kaydeder. */
  mutate: (fn: (p: DeckProfile) => DeckProfile) => void;
  undo: () => void;
  replaceProfile: (p: DeckProfile) => void;
  /** OBS kaynaklı değişiklik: aktif profile yazılır, geçmişe eklenmez, açık sayfa korunur. */
  applyRemote: (p: DeckProfile) => void;
  /**
   * Bilgisayardan gelen düzen: kendi profiline yazılır (yoksa eklenir) ve o profile geçilir.
   * Gönderilmemiş düzenlemesi olan (`unsynced`) profil ezilecekse kopyası kalır; kopyanın adını döndürür.
   */
  applyHubDeck: (p: DeckProfile, hasId: boolean, unsynced: readonly string[]) => string | undefined;
  /** OBS'te adı değişen sahne ya da kaynağı bütün profillerdeki tuşlarda izler. */
  renameObs: (from: string, to: string) => void;
  /** Kayıtlı başka bir profile geçer. */
  switchProfile: (id: string) => void;
  /** Yeni bir profil (ör. hazır deste) ekler ve onu aktif eder. */
  addProfile: (p: DeckProfile) => void;
  /** Profilin kopyasını oluşturur ve ona geçer. */
  duplicateProfile: (id: string) => void;
  /** Profilin adını değiştirir. */
  renameProfile: (id: string, name: string) => void;
  /** Profili siler (en az bir profil her zaman kalır). */
  deleteProfile: (id: string) => void;
}

const withId = (p: DeckProfile): DeckProfile => (p.id ? p : { ...p, id: newId() });

let saveTimer: ReturnType<typeof setTimeout> | undefined;
const persist = (profiles: DeckProfile[], activeId: string) => {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const payload: StoredLibrary = { activeId, profiles };
    AsyncStorage.setItem(LIBRARY_KEY, JSON.stringify(payload)).catch(() => {});
  }, 250);
};

export const useDeck = create<DeckStore>((set, get) => {
  const initial = withId(defaultProfile());
  const syncActive = (profiles: DeckProfile[], activeId: string, extra?: Partial<DeckStore>) => {
    const active = profiles.find((p) => p.id === activeId) ?? profiles[0];
    const pageId = active.pages.some((pg) => pg.id === get().pageId) ? get().pageId : active.pages[0].id;
    set({ profiles, activeProfileId: active.id!, profile: active, pageId, ...extra });
    persist(profiles, active.id!);
  };

  return {
    loaded: false,
    profiles: [initial],
    activeProfileId: initial.id!,
    profile: initial,
    pageId: initial.pages[0].id,
    editing: false,
    history: [],
    userEdits: 0,

    load: async () => {
      try {
        const rawLib = await AsyncStorage.getItem(LIBRARY_KEY);
        if (rawLib) {
          const parsed = JSON.parse(rawLib) as StoredLibrary;
          if (Array.isArray(parsed?.profiles) && parsed.profiles.length) {
            const profiles = parsed.profiles.map((x) => withId(validateProfile(x)));
            const active = profiles.find((p) => p.id === parsed.activeId) ?? profiles[0];
            set({ profiles, activeProfileId: active.id!, profile: active, pageId: active.pages[0].id, loaded: true });
            return;
          }
        }
        const rawLegacy = await AsyncStorage.getItem(LEGACY_KEY);
        if (rawLegacy) {
          const p = withId(validateProfile(JSON.parse(rawLegacy)));
          set({ profiles: [p], activeProfileId: p.id!, profile: p, pageId: p.pages[0].id, loaded: true });
          persist([p], p.id!);
          return;
        }
      } catch {}
      persist(get().profiles, get().activeProfileId);
      set({ loaded: true });
    },

    setPage: (id) => {
      if (get().profile.pages.some((p) => p.id === id)) set({ pageId: id });
    },

    setEditing: (v) => set({ editing: v, history: v ? get().history : [] }),

    mutate: (fn) => {
      const prev = get().profile;
      const next = withId(fn(prev));
      if (next === prev) return;
      const fixed = { ...next, id: prev.id };
      const history = [...get().history, prev].slice(-MAX_HISTORY);
      const profiles = get().profiles.map((p) => (p.id === prev.id ? fixed : p));
      syncActive(profiles, fixed.id!, { history, userEdits: get().userEdits + 1 });
    },

    undo: () => {
      const h = get().history;
      if (!h.length) return;
      const prev = withId(h[h.length - 1]);
      const id = get().activeProfileId;
      const fixed = { ...prev, id };
      const profiles = get().profiles.map((p) => (p.id === id ? fixed : p));
      syncActive(profiles, id, { history: h.slice(0, -1), userEdits: get().userEdits + 1 });
    },

    applyRemote: (p) => {
      const id = get().activeProfileId;
      const fixed = { ...p, id };
      const profiles = get().profiles.map((x) => (x.id === id ? fixed : x));
      syncActive(profiles, id);
    },

    applyHubDeck: (p, hasId, unsynced) => {
      const r = mergeHubDeck(get().profiles, get().activeProfileId, p, hasId, unsynced);
      // Başka profile geçildiyse geri alma geçmişi eski profile aittir.
      syncActive(r.profiles, r.activeId, r.activeId === get().activeProfileId ? undefined : { history: [] });
      return r.kept;
    },

    renameObs: (from, to) => {
      const cur = get().profiles;
      const profiles = cur.map((x) => renameObsName(x, from, to));
      // Geri alma da eski ada dönmesin.
      if (profiles.some((x, i) => x !== cur[i]))
        syncActive(profiles, get().activeProfileId, { history: get().history.map((x) => renameObsName(x, from, to)) });
    },

    replaceProfile: (p) => {
      const id = get().activeProfileId;
      const valid = { ...validateProfile(p), id };
      const profiles = get().profiles.map((x) => (x.id === id ? valid : x));
      const history = [...get().history, get().profile].slice(-MAX_HISTORY);
      set({
        profiles,
        activeProfileId: id,
        profile: valid,
        pageId: valid.pages[0].id,
        history,
        userEdits: get().userEdits + 1,
      });
      persist(profiles, id);
    },

    switchProfile: (id) => {
      const target = get().profiles.find((p) => p.id === id);
      if (!target) return;
      set({
        activeProfileId: target.id!,
        profile: target,
        pageId: target.pages[0].id,
        history: [],
        editing: false,
      });
      persist(get().profiles, target.id!);
    },

    addProfile: (p) => {
      const valid = withId({ ...validateProfile(p), id: newId() });
      const profiles = [...get().profiles, valid];
      set({
        profiles,
        activeProfileId: valid.id!,
        profile: valid,
        pageId: valid.pages[0].id,
        history: [],
        editing: false,
      });
      persist(profiles, valid.id!);
    },

    duplicateProfile: (id) => {
      const src = get().profiles.find((p) => p.id === id);
      if (!src) return;
      const clone: DeckProfile = validateProfile(JSON.parse(JSON.stringify(src)));
      clone.id = newId();
      clone.name = `${src.name} (kopya)`;
      const profiles = [...get().profiles, clone];
      set({
        profiles,
        activeProfileId: clone.id,
        profile: clone,
        pageId: clone.pages[0].id,
        history: [],
      });
      persist(profiles, clone.id);
    },

    renameProfile: (id, name) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const profiles = get().profiles.map((p) => (p.id === id ? { ...p, name: trimmed } : p));
      const activeId = get().activeProfileId;
      // Geri alma düzeni geri getirir, adı değil: geçmiş de yeni adı taşır.
      const extra = { userEdits: get().userEdits + 1, history: get().history.map((p) => ({ ...p, name: trimmed })) };
      syncActive(profiles, activeId, id === activeId ? extra : undefined);
    },

    deleteProfile: (id) => {
      const cur = get().profiles;
      if (cur.length <= 1) return;
      const profiles = cur.filter((p) => p.id !== id);
      const nextActive = get().activeProfileId === id ? profiles[0].id! : get().activeProfileId;
      const active = profiles.find((p) => p.id === nextActive) ?? profiles[0];
      set({
        profiles,
        activeProfileId: active.id!,
        profile: active,
        pageId: active.pages[0].id,
        history: [],
      });
      persist(profiles, active.id!);
    },
  };
});

