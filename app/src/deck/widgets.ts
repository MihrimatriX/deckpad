import { create } from 'zustand';
import type { DeckAction, DeckButton } from './model';
import type { ButtonState } from './run';

// Akıllı tuşlar (geri sayım, kronometre, sayaç) durumu.
// React'tan bağımsızdır; çalışan zamanlayıcı varken tek bir 500 ms döngüsü döner, yoksa tamamen durur.

type TimerAction = Extract<DeckAction, { type: 'timer' }>;
type CounterAction = Extract<DeckAction, { type: 'counter' }>;

export interface TimerState {
  mode: 'countdown' | 'stopwatch';
  running: boolean;
  /** Geri sayımda kalan (ms), kronometrede geçen (ms). */
  ms: number;
  totalMs: number;
  done: boolean;
  obsSource?: string;
  format?: string;
  doneText?: string;
  lastText?: string;
  lastTickAt?: number;
}

export interface WidgetsState {
  timers: Record<string, TimerState>;
  counters: Record<string, number>;
}

export const useWidgets = create<WidgetsState>(() => ({ timers: {}, counters: {} }));

/** OBS metin kaynağını güncelleyen dış enjeksiyon (döngüsel bağımlılığı önler). */
let obsWriter: ((source: string, text: string) => void) | null = null;
export function setWidgetObsWriter(fn: ((source: string, text: string) => void) | null) {
  obsWriter = fn;
}

/** Milisaniyeyi "05:00" ya da "1:02:15" biçimine çevirir. */
export function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

let loopTimer: ReturnType<typeof setInterval> | undefined;

function ensureLoop() {
  const anyRunning = Object.values(useWidgets.getState().timers).some((t) => t.running);
  if (anyRunning && !loopTimer) {
    loopTimer = setInterval(() => tickTimers(Date.now()), 500);
    // Node test ortamında sürecin kapanmasını engellemesin.
    if (typeof (loopTimer as any).unref === 'function') (loopTimer as any).unref();
  } else if (!anyRunning && loopTimer) {
    clearInterval(loopTimer);
    loopTimer = undefined;
  }
}

function pushObs(source: string | undefined, text: string) {
  if (source && obsWriter) obsWriter(source, text);
}

/** Tüm çalışan zamanlayıcıları `now` anına ilerletir (testler için dışa açık). */
export function tickTimers(now = Date.now()) {
  const cur = useWidgets.getState().timers;
  let changed = false;
  const next: Record<string, TimerState> = { ...cur };

  for (const [id, t] of Object.entries(cur)) {
    if (!t.running) continue;
    const dt = Math.max(0, now - (t.lastTickAt ?? now));
    changed = true;
    if (t.mode === 'countdown') {
      const ms = Math.max(0, t.ms - dt);
      const done = ms <= 0;
      const clock = formatClock(ms);
      const text = done ? (t.doneText ?? '') : (t.format || '{t}').replace('{t}', clock);
      if (text !== t.lastText) pushObs(t.obsSource, text);
      next[id] = { ...t, ms, done, running: !done, lastText: text, lastTickAt: now };
    } else {
      const ms = t.ms + dt;
      const clock = formatClock(Math.floor(ms / 1000) * 1000);
      const text = (t.format || '{t}').replace('{t}', clock);
      if (text !== t.lastText) pushObs(t.obsSource, text);
      next[id] = { ...t, ms, lastText: text, lastTickAt: now };
    }
  }

  if (changed) useWidgets.setState({ timers: next });
  ensureLoop();
}

/** Geri sayım/kronometre tuşuna kısa basış: başlat ↔ duraklat; bitmişse baştan başlatır. */
export function toggleTimer(buttonId: string, a: TimerAction, now = Date.now()) {
  const totalMs = Math.max(1, a.seconds ?? 300) * 1000;
  const cur = useWidgets.getState().timers[buttonId];
  let next: TimerState;

  if (!cur || cur.mode !== a.mode || cur.done) {
    const startMs = a.mode === 'countdown' ? totalMs : 0;
    const text = (a.format || '{t}').replace('{t}', formatClock(startMs));
    pushObs(a.obsSource, text);
    next = {
      mode: a.mode,
      running: true,
      ms: startMs,
      totalMs,
      done: false,
      obsSource: a.obsSource,
      format: a.format,
      doneText: a.doneText,
      lastText: text,
      lastTickAt: now,
    };
  } else if (cur.running) {
    tickTimers(now);
    const fresh = useWidgets.getState().timers[buttonId] ?? cur;
    next = { ...fresh, running: false, lastTickAt: now };
  } else {
    next = {
      ...cur,
      running: true,
      obsSource: a.obsSource,
      format: a.format,
      doneText: a.doneText,
      lastTickAt: now,
    };
  }

  useWidgets.setState((s) => ({ timers: { ...s.timers, [buttonId]: next } }));
  ensureLoop();
}

/** Geri sayım/kronometreyi sıfırlar (uzun basışta çağrılır). */
export function resetTimer(buttonId: string, a: TimerAction) {
  const cur = useWidgets.getState().timers[buttonId];
  if (a.obsSource || cur?.obsSource) pushObs(a.obsSource ?? cur?.obsSource, '');
  useWidgets.setState((s) => {
    const timers = { ...s.timers };
    delete timers[buttonId];
    return { timers };
  });
  ensureLoop();
}

/** Sayaç tuşuna kısa basış: değeri artırır (veya step negatifse azaltır). */
export function stepCounter(buttonId: string, a: CounterAction): number {
  const cur = useWidgets.getState().counters[buttonId] ?? 0;
  const val = cur + (a.step ?? 1);
  useWidgets.setState((s) => ({ counters: { ...s.counters, [buttonId]: val } }));
  if (a.obsSource) pushObs(a.obsSource, (a.format || '{n}').replace('{n}', String(val)));
  return val;
}

/** Sayacı sıfırlar (uzun basışta çağrılır). */
export function resetCounter(buttonId: string, a: CounterAction) {
  useWidgets.setState((s) => ({ counters: { ...s.counters, [buttonId]: 0 } }));
  if (a.obsSource) pushObs(a.obsSource, (a.format || '{n}').replace('{n}', '0'));
}

/** Tüm akıllı tuş durumlarını temizler (testler için). */
export function clearWidgets() {
  if (loopTimer) {
    clearInterval(loopTimer);
    loopTimer = undefined;
  }
  useWidgets.setState({ timers: {}, counters: {} });
}

/** Akıllı tuşun (zamanlayıcı/sayaç) kapağındaki canlı gösterge. Akıllı tuş değilse null. */
export function widgetButtonState(b: DeckButton, w: WidgetsState): ButtonState | null {
  if (b.spacer || b.showState === false) return null;
  const a = b.actions.find((x) => x.type !== 'delay');
  if (!a) return null;
  if (a.type === 'timer') {
    const t = w.timers[b.id];
    if (!t) {
      const initial = a.mode === 'countdown' ? formatClock((a.seconds ?? 300) * 1000) : '00:00';
      return { active: false, sub: initial };
    }
    if (t.done) return { active: true, tone: 'live', sub: 'BİTTİ' };
    const label = formatClock(t.mode === 'stopwatch' ? Math.floor(t.ms / 1000) * 1000 : t.ms);
    if (!t.running) return { active: true, tone: 'warning', sub: label };
    const low = t.mode === 'countdown' && t.ms <= 10_000;
    return { active: true, tone: low ? 'live' : 'accent', sub: label };
  }
  if (a.type === 'counter') {
    const n = w.counters[b.id] ?? 0;
    return n !== 0 ? { active: true, tone: 'accent', sub: String(n) } : { active: false, sub: '0' };
  }
  return null;
}
