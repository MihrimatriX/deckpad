import { newId, type DeckButton, type DeckPage, type DeckProfile } from './model';

// ---------- Saf yardımcılar (mutate içinde kullanılır) ----------

export const updatePage = (p: DeckProfile, pageId: string, fn: (pg: DeckPage) => DeckPage): DeckProfile => ({
  ...p,
  pages: p.pages.map((pg) => (pg.id === pageId ? fn(pg) : pg)),
});

export const upsertButton = (p: DeckProfile, pageId: string, b: DeckButton): DeckProfile =>
  updatePage(p, pageId, (pg) => {
    const exists = pg.buttons.some((x) => x.id === b.id);
    return { ...pg, buttons: exists ? pg.buttons.map((x) => (x.id === b.id ? b : x)) : [...pg.buttons, b] };
  });

export const removeButton = (p: DeckProfile, pageId: string, id: string): DeckProfile =>
  updatePage(p, pageId, (pg) => ({ ...pg, buttons: pg.buttons.filter((b) => b.id !== id) }));

export const duplicateButton = (p: DeckProfile, pageId: string, id: string): DeckProfile =>
  updatePage(p, pageId, (pg) => {
    const i = pg.buttons.findIndex((b) => b.id === id);
    if (i < 0) return pg;
    const copy: DeckButton = { ...pg.buttons[i], id: newId(), actions: pg.buttons[i].actions.map((a) => ({ ...a })) };
    const buttons = [...pg.buttons];
    buttons.splice(i + 1, 0, copy);
    return { ...pg, buttons };
  });

export const addPage = (p: DeckProfile, name: string, kind?: DeckPage['kind']): { profile: DeckProfile; id: string } => {
  const id = newId();
  const page: DeckPage = { id, name, cols: 3, rows: 4, buttons: [], ...(kind ? { kind } : {}) };
  return { id, profile: { ...p, pages: [...p.pages, page] } };
};

export const removePage = (p: DeckProfile, pageId: string): DeckProfile => {
  if (p.pages.length <= 1) return p;
  const pages = p.pages
    .filter((pg) => pg.id !== pageId)
    // Silinen sayfaya giden butonlar boşa düşmesin.
    .map((pg) => ({
      ...pg,
      buttons: pg.buttons.map((b) => ({
        ...b,
        actions: b.actions.map((a) => (a.type === 'page' && a.pageId === pageId ? { ...a, pageId: '' } : a)),
        ...(b.longPressActions
          ? {
              longPressActions: b.longPressActions.map((a) => (a.type === 'page' && a.pageId === pageId ? { ...a, pageId: '' } : a)),
            }
          : {}),
      })),
    }));
  return {
    ...p,
    pages,
    autoScenesPageId: p.autoScenesPageId === pageId ? undefined : p.autoScenesPageId,
    autoSfxPageId: p.autoSfxPageId === pageId ? undefined : p.autoSfxPageId,
  };
};

/** Butonu (kopyalayarak veya taşıyarak) başka bir sayfaya aktarır. */
export const transferButton = (
  p: DeckProfile,
  fromPageId: string,
  buttonId: string,
  toPageId: string,
  copy = false,
): DeckProfile => {
  if (fromPageId === toPageId) return p;
  const src = p.pages.find((pg) => pg.id === fromPageId);
  const dst = p.pages.find((pg) => pg.id === toPageId);
  if (!src || !dst || dst.kind === 'mixer') return p;
  const btn = src.buttons.find((b) => b.id === buttonId);
  if (!btn) return p;
  const placed: DeckButton = copy
    ? {
        ...btn,
        id: newId(),
        actions: btn.actions.map((a) => ({ ...a })),
        ...(btn.longPressActions ? { longPressActions: btn.longPressActions.map((a) => ({ ...a })) } : {}),
      }
    : btn;
  return {
    ...p,
    pages: p.pages.map((pg) => {
      if (pg.id === fromPageId && !copy) return { ...pg, buttons: pg.buttons.filter((b) => b.id !== buttonId) };
      if (pg.id === toPageId) return { ...pg, buttons: [...pg.buttons, placed] };
      return pg;
    }),
  };
};

export const movePage = (p: DeckProfile, pageId: string, dir: -1 | 1): DeckProfile => {
  const i = p.pages.findIndex((pg) => pg.id === pageId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= p.pages.length) return p;
  const pages = [...p.pages];
  [pages[i], pages[j]] = [pages[j], pages[i]];
  return { ...p, pages };
};

/**
 * Otomatik sayfanın ("Sahneler", "Ses efektleri") tuşlarını OBS'teki güncel adlarla eşitler.
 * - `buttons`: sayfadaki tuşlar; "Ana sayfa" tuşu ve kullanıcının eklediği ya da düzenlediği tuşlar da buradadır.
 * - `names`: OBS'teki adlar, OBS'teki sırayla (sahneler ya da "Ses Efektleri" sahnesinin kaynakları).
 * - `bound`: tuş bir OBS adına bağlıysa o adı, değilse undefined döner.
 * - `make`: verilen adlar için yeni tuşlar üretir.
 * Değişiklik yoksa `buttons` dizisinin kendisini döndür: çağıran yer bunu "dokunma" diye okur
 * (yoksa her OBS olayında deste yeniden kaydedilir ve bilgisayara gönderilir).
 */
export function syncAutoButtons(
  buttons: DeckButton[],
  names: string[],
  bound: (b: DeckButton) => string | undefined,
  make: (names: string[]) => DeckButton[],
): DeckButton[] {
  // ponytail: yalnız eksikler eklenir, hiçbir tuş silinmez. OBS'te silinen ya da adı değişen sahnenin tuşu kalır
  // (elle silinir), kullanıcının sildiği tuş ise geri gelir; rahatsız ederse profile "görülen adlar" listesi eklenir.
  const have = new Set(buttons.map(bound));
  const missing = names.filter((n) => !have.has(n));
  return missing.length ? [...buttons, ...make(missing)] : buttons;
}

/** İçe aktarılan JSON'u doğrular; bozuk alanları düzeltir. */
export function validateProfile(raw: any): DeckProfile {
  if (!raw || !Array.isArray(raw.pages) || !raw.pages.length) throw new Error('Geçersiz deste dosyası');
  const cleanActions = (arr: any) => (Array.isArray(arr) ? arr.filter((a: any) => a && typeof a.type === 'string') : []);
  const pages: DeckPage[] = raw.pages.map((pg: any) => ({
    id: String(pg.id || newId()),
    name: String(pg.name || 'Sayfa'),
    ...(typeof pg.icon === 'string' && pg.icon ? { icon: pg.icon } : {}),
    ...(pg.kind === 'mixer' ? { kind: 'mixer' as const } : {}),
    ...(typeof pg.preview === 'boolean' ? { preview: pg.preview } : {}),
    cols: clamp(Number(pg.cols) || 3, 1, 8),
    rows: clamp(Number(pg.rows) || 4, 1, 10),
    buttons: Array.isArray(pg.buttons)
      ? pg.buttons
          .filter((b: any) => b && typeof b === 'object')
          .map((b: any) => {
            const longPress = cleanActions(b.longPressActions);
            return {
              ...b,
              id: String(b.id || newId()),
              label: String(b.label ?? ''),
              color: typeof b.color === 'string' ? b.color : '#1A2D52',
              actions: cleanActions(b.actions),
              ...(longPress.length ? { longPressActions: longPress } : { longPressActions: undefined }),
            };
          })
      : [],
  }));
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
    version: 1,
    name: String(raw.name || 'Deste'),
    pages,
    autoScenesPageId: typeof raw.autoScenesPageId === 'string' ? raw.autoScenesPageId : undefined,
    autoSfxPageId: typeof raw.autoSfxPageId === 'string' ? raw.autoSfxPageId : undefined,
  };
}

const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, Math.round(n)));
