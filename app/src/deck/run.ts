import { hubClient, type HubState, type PcAction } from '../hub/client';
import { obsClient, type BatchResult } from '../obs/client';
import { filterKey, itemKey, useObs, type ObsState } from '../obs/store';
import { isPcAction, type DeckAction, type DeckButton } from './model';
import { resetCounter, resetTimer, stepCounter, toggleTimer } from './widgets';

type Req = { requestType: string; requestData?: Record<string, unknown> };

const MEDIA = 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_';
const MON_NONE = 'OBS_MONITORING_TYPE_NONE';
const MON_ONLY = 'OBS_MONITORING_TYPE_MONITOR_ONLY';
const MON_BOTH = 'OBS_MONITORING_TYPE_MONITOR_AND_OUTPUT';

export interface RunContext {
  goToPage: (pageId: string) => void;
  /** "Basınca yazı sor" bildirim eylemi için kullanıcıdan anlık metin ister (iptal → null). */
  promptText?: (title: string, initial?: string) => Promise<string | null>;
}

/**
 * Butonun eylemlerini (kısa basış ya da `longPress: true` ise uzun basış) sırayla çalıştırır.
 * Ardışık OBS istekleri tek bir RequestBatch ile gider; "bekle" adımı OBS'in Sleep isteğine dönüşür.
 */
export async function runButton(button: DeckButton, ctx: RunContext, opts?: { longPress?: boolean }): Promise<string[]> {
  if (opts?.longPress) {
    if (button.longPressActions?.length) return runActions(button.longPressActions, ctx, button.id);
    // Özel uzun basış yoksa akıllı tuşlarda (zamanlayıcı/sayaç) uzun basış sıfırlar.
    const primary = button.actions.find((a) => a.type === 'timer' || a.type === 'counter');
    if (primary?.type === 'timer') {
      resetTimer(button.id, primary);
      return [];
    }
    if (primary?.type === 'counter') {
      resetCounter(button.id, primary);
      return [];
    }
    return [];
  }
  return runActions(button.actions, ctx, button.id);
}

export async function runActions(actions: DeckAction[], ctx: RunContext, buttonId = ''): Promise<string[]> {
  const errors: string[] = [];
  let batch: Req[] = [];

  const flush = async () => {
    if (!batch.length) return;
    const sent = batch;
    batch = [];
    const results: BatchResult[] = await obsClient.batch(sent, false);
    results.forEach((r) => {
      if (!r.requestStatus.result) errors.push(r.requestStatus.comment || `${r.requestType} başarısız`);
    });
  };

  for (const action of actions) {
    try {
      if (action.type === 'page') {
        await flush();
        if (action.pageId) ctx.goToPage(action.pageId);
        continue;
      }
      if (action.type === 'timer') {
        await flush();
        toggleTimer(buttonId, action);
        continue;
      }
      if (action.type === 'counter') {
        await flush();
        stepCounter(buttonId, action);
        continue;
      }
      if (action.type === 'notify') {
        await flush();
        let text = action.text;
        if (action.prompt) {
          if (!ctx.promptText) continue;
          const entered = await ctx.promptText('Ekrana bildirim gönder', action.text);
          if (entered === null || !entered.trim()) continue;
          text = entered.trim();
        }
        await obsClient.showNotification(text, action.seconds);
        continue;
      }
      if (isPcAction(action)) {
        // Sıra korunur: önce birikmiş OBS istekleri, sonra bilgisayar eylemi.
        await flush();
        const r = await hubClient.run(toPcAction(action));
        if (!r.ok) errors.push(r.message ?? 'Bilgisayar eylemi başarısız');
        continue;
      }
      if (action.type === 'delay' && !batch.length) {
        // Bilgisayar ya da yerel eylemlerden sonra beklemek için OBS'e gerek yok.
        await new Promise((res) => setTimeout(res, Math.max(0, Math.min(action.ms, 50000))));
        continue;
      }
      const reqs = await toRequests(action, useObs.getState());
      batch.push(...reqs);
    } catch (e: any) {
      errors.push(e?.message ?? String(e));
    }
  }
  try {
    await flush();
  } catch (e: any) {
    errors.push(e?.message ?? String(e));
  }
  return errors;
}

/** Deste eylemini StudioHub'ın beklediği biçime çevirir. */
export function toPcAction(a: DeckAction): PcAction {
  switch (a.type) {
    case 'pcKeys':
      return { op: 'keys', keys: a.keys };
    case 'pcText':
      return { op: 'text', text: a.text };
    case 'pcLaunch':
      return { op: 'launch', path: a.path, args: a.args };
    case 'pcUrl':
      return { op: 'url', url: a.url };
    case 'pcMedia':
      return { op: 'media', key: a.key };
    case 'pcVolume':
      return { op: 'volume', mode: a.mode, value: a.value };
    case 'pcSlide':
      return { op: 'slide', dir: a.dir };
    case 'pcFocus':
      return { op: 'focus', query: a.query };
    case 'pcAppAudio':
      return { op: 'appAudio', app: a.app, mode: a.mode, value: a.value };
    default:
      throw new Error(`${a.type} bir bilgisayar eylemi değil`);
  }
}

const pick = <T>(mode: string, map: Record<string, T>): T => {
  const v = map[mode];
  if (v === undefined) throw new Error(`Bilinmeyen mod: ${mode}`);
  return v;
};

async function toRequests(a: DeckAction, s: ObsState): Promise<Req[]> {
  switch (a.type) {
    case 'scene':
      return [{ requestType: 'SetCurrentProgramScene', requestData: { sceneName: a.scene } }];
    case 'previewScene':
      return [{ requestType: 'SetCurrentPreviewScene', requestData: { sceneName: a.scene } }];
    case 'record':
      return [{ requestType: pick(a.mode, { toggle: 'ToggleRecord', start: 'StartRecord', stop: 'StopRecord' }) }];
    case 'recordPause':
      return [
        { requestType: pick(a.mode, { toggle: 'ToggleRecordPause', pause: 'PauseRecord', resume: 'ResumeRecord' }) },
      ];
    case 'stream':
      return [{ requestType: pick(a.mode, { toggle: 'ToggleStream', start: 'StartStream', stop: 'StopStream' }) }];
    case 'mute': {
      const inputName = obsClient.resolveInput(a.input);
      if (a.mode === 'toggle') return [{ requestType: 'ToggleInputMute', requestData: { inputName } }];
      return [{ requestType: 'SetInputMute', requestData: { inputName, inputMuted: a.mode === 'on' } }];
    }
    case 'volume':
      return [
        {
          requestType: 'SetInputVolume',
          requestData: { inputName: obsClient.resolveInput(a.input), inputVolumeDb: a.db },
        },
      ];
    case 'volumeStep': {
      const inputName = obsClient.resolveInput(a.input);
      let current = s.volumes[inputName];
      if (current === undefined) {
        const r = await obsClient.call<{ inputVolumeDb: number }>('GetInputVolume', { inputName });
        current = r.inputVolumeDb;
      }
      // -100 dB (-∞) iken artırılırsa duyulabilir bir tabandan (-40 dB) başlasın.
      const base = current <= -99 && a.deltaDb > 0 ? -40 : current;
      const next = Math.max(-100, Math.min(26, Math.round((base + a.deltaDb) * 10) / 10));
      return [{ requestType: 'SetInputVolume', requestData: { inputName, inputVolumeDb: next } }];
    }
    case 'monitor': {
      const inputName = obsClient.resolveInput(a.input);
      let monitorType: string;
      if (a.mode === 'toggle') {
        const cur =
          s.monitors[inputName] ??
          (await obsClient.call<{ monitorType: string }>('GetInputAudioMonitorType', { inputName })).monitorType;
        monitorType = cur === MON_NONE ? MON_BOTH : MON_NONE;
      } else {
        monitorType = pick(a.mode, { none: MON_NONE, monitorOnly: MON_ONLY, both: MON_BOTH });
      }
      return [{ requestType: 'SetInputAudioMonitorType', requestData: { inputName, monitorType } }];
    }
    case 'sourceVisibility': {
      const sceneItemId = await obsClient.sceneItemId(a.scene, a.source);
      let enabled: boolean;
      if (a.mode === 'toggle') {
        const known = s.sceneItems[itemKey(a.scene, a.source)];
        const current =
          known ??
          (await obsClient.call<{ sceneItemEnabled: boolean }>('GetSceneItemEnabled', {
            sceneName: a.scene,
            sceneItemId,
          })).sceneItemEnabled;
        enabled = !current;
      } else enabled = a.mode === 'on';
      return [
        {
          requestType: 'SetSceneItemEnabled',
          requestData: { sceneName: a.scene, sceneItemId, sceneItemEnabled: enabled },
        },
      ];
    }
    case 'filter': {
      const sourceName = obsClient.resolveInput(a.source);
      let enabled: boolean;
      if (a.mode === 'toggle') {
        const known = s.filters[filterKey(sourceName, a.filter)];
        const current =
          known ??
          (await obsClient.call<{ filterEnabled: boolean }>('GetSourceFilter', {
            sourceName,
            filterName: a.filter,
          })).filterEnabled;
        enabled = !current;
      } else enabled = a.mode === 'on';
      return [
        {
          requestType: 'SetSourceFilterEnabled',
          requestData: { sourceName, filterName: a.filter, filterEnabled: enabled },
        },
      ];
    }
    case 'transition': {
      const reqs: Req[] = [{ requestType: 'SetCurrentSceneTransition', requestData: { transitionName: a.name } }];
      if (a.durationMs && a.durationMs >= 50)
        reqs.push({
          requestType: 'SetCurrentSceneTransitionDuration',
          requestData: { transitionDuration: Math.min(a.durationMs, 20000) },
        });
      return reqs;
    }
    case 'studioTransition':
      return [{ requestType: 'TriggerStudioModeTransition' }];
    case 'studioMode': {
      const enabled = a.mode === 'toggle' ? !s.studioMode : a.mode === 'on';
      return [{ requestType: 'SetStudioModeEnabled', requestData: { studioModeEnabled: enabled } }];
    }
    case 'profile':
      return [{ requestType: 'SetCurrentProfile', requestData: { profileName: a.name } }];
    case 'sceneCollection':
      return [{ requestType: 'SetCurrentSceneCollection', requestData: { sceneCollectionName: a.name } }];
    case 'screenshot': {
      const sourceName = a.source || s.programScene;
      if (!sourceName) throw new Error('Görüntü alınacak sahne bulunamadı');
      const dirRes = await obsClient.call<{ recordDirectory: string }>('GetRecordDirectory');
      const dir = (dirRes.recordDirectory || '').replace(/[\\/]+$/, '');
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const sep = dir.includes('\\') ? '\\' : '/';
      return [
        {
          requestType: 'SaveSourceScreenshot',
          requestData: {
            sourceName,
            imageFormat: 'png',
            imageFilePath: `${dir}${sep}deckpad-${stamp}.png`,
          },
        },
      ];
    }
    case 'media': {
      const inputName = obsClient.resolveInput(a.input);
      let action: string;
      if (a.mode === 'playPause') {
        const st = await obsClient.call<{ mediaState: string }>('GetMediaInputStatus', { inputName });
        if (st.mediaState === 'OBS_MEDIA_STATE_PLAYING') action = 'PAUSE';
        else if (st.mediaState === 'OBS_MEDIA_STATE_PAUSED') action = 'PLAY';
        else action = 'RESTART';
      } else {
        action = pick(a.mode, { restart: 'RESTART', stop: 'STOP', next: 'NEXT', previous: 'PREVIOUS' });
      }
      return [{ requestType: 'TriggerMediaInputAction', requestData: { inputName, mediaAction: MEDIA + action } }];
    }
    case 'replayBuffer':
      return [
        {
          requestType: pick(a.mode, {
            toggle: 'ToggleReplayBuffer',
            start: 'StartReplayBuffer',
            stop: 'StopReplayBuffer',
          }),
        },
      ];
    case 'replaySave':
      return [{ requestType: 'SaveReplayBuffer' }];
    case 'chapter':
      return [{ requestType: 'CreateRecordChapter', requestData: a.name ? { chapterName: a.name } : {} }];
    case 'virtualCam':
      return [
        { requestType: pick(a.mode, { toggle: 'ToggleVirtualCam', start: 'StartVirtualCam', stop: 'StopVirtualCam' }) },
      ];
    case 'hotkey':
      return [{ requestType: 'TriggerHotkeyByName', requestData: { hotkeyName: a.name } }];
    case 'delay':
      return [{ requestType: 'Sleep', requestData: { sleepMillis: Math.max(0, Math.min(a.ms, 50000)) } }];
    case 'page':
    case 'notify':
    case 'timer':
    case 'counter':
      return [];
    default:
      return [];
  }
}

// ---------- Butonun canlı durumu ----------

export type Tone = 'accent' | 'live' | 'warning' | 'success';
export interface ButtonState {
  active: boolean;
  tone?: Tone;
  sub?: string;
  iconOverride?: string;
}

const OFF_ICONS: Record<string, string> = {
  mic: 'mic-off',
  'volume-high': 'volume-mute',
  'volume-medium': 'volume-mute',
  videocam: 'videocam-off',
  eye: 'eye-off',
};

export function buttonState(b: DeckButton, s: ObsState): ButtonState {
  const none: ButtonState = { active: false };
  if (b.showState === false || b.spacer || s.status !== 'connected') return none;
  const a = b.actions.find((x) => x.type !== 'delay');
  if (!a) return none;
  switch (a.type) {
    case 'record':
      if (!s.record.active) return none;
      return s.record.paused
        ? { active: true, tone: 'warning', sub: `DURAKLATILDI ${s.record.timecode ?? ''}`.trim() }
        : { active: true, tone: 'live', sub: s.record.timecode ?? 'KAYIT' };
    case 'recordPause':
      return s.record.paused ? { active: true, tone: 'warning', sub: 'DURAKLATILDI', iconOverride: 'play' } : none;
    case 'stream':
      return s.stream.active ? { active: true, tone: 'live', sub: s.stream.timecode ?? 'CANLI' } : none;
    case 'scene':
      if (s.programScene === a.scene) return { active: true, tone: 'live', sub: 'YAYINDA' };
      if (s.studioMode && s.previewScene === a.scene) return { active: true, tone: 'success', sub: 'ÖNİZLEME' };
      return none;
    case 'previewScene':
      if (s.studioMode && s.previewScene === a.scene) return { active: true, tone: 'success', sub: 'ÖNİZLEME' };
      if (s.programScene === a.scene) return { active: true, tone: 'live', sub: 'YAYINDA' };
      return none;
    case 'mute': {
      let name: string;
      try {
        name = obsClient.resolveInput(a.input);
      } catch {
        return none;
      }
      const muted = s.muted[name];
      if (muted === undefined) return none;
      return muted
        ? { active: true, tone: 'live', sub: 'KAPALI', iconOverride: b.icon ? OFF_ICONS[b.icon] : undefined }
        : { active: false };
    }
    case 'volumeStep': {
      let name: string;
      try {
        name = obsClient.resolveInput(a.input);
      } catch {
        return none;
      }
      const db = s.volumes[name];
      if (db === undefined) return none;
      return { active: false, sub: db <= -99 ? '-∞ dB' : `${db.toFixed(0)} dB` };
    }
    case 'monitor': {
      let name: string;
      try {
        name = obsClient.resolveInput(a.input);
      } catch {
        return none;
      }
      const m = s.monitors[name];
      if (!m || m === MON_NONE) return none;
      return { active: true, tone: 'accent', sub: m === MON_ONLY ? 'KULAKLIK' : 'MONİTÖR' };
    }
    case 'sourceVisibility': {
      const v = s.sceneItems[itemKey(a.scene, a.source)];
      if (v === undefined) return none;
      return v ? { active: true, tone: 'accent', sub: 'GÖRÜNÜR' } : { active: false, iconOverride: b.icon ? OFF_ICONS[b.icon] : undefined };
    }
    case 'filter': {
      let src: string;
      try {
        src = obsClient.resolveInput(a.source);
      } catch {
        return none;
      }
      return s.filters[filterKey(src, a.filter)] ? { active: true, tone: 'accent', sub: 'AÇIK' } : none;
    }
    case 'studioMode':
      return s.studioMode ? { active: true, tone: 'accent', sub: 'AÇIK' } : none;
    case 'replayBuffer':
      return s.replayBuffer.active ? { active: true, tone: 'accent', sub: 'AÇIK' } : none;
    case 'virtualCam':
      return s.virtualCam ? { active: true, tone: 'accent', sub: 'AÇIK' } : none;
    case 'transition':
      return s.currentTransition === a.name ? { active: true, tone: 'accent', sub: 'SEÇİLİ' } : none;
    case 'profile':
      return s.currentProfile === a.name ? { active: true, tone: 'accent', sub: 'SEÇİLİ' } : none;
    case 'sceneCollection':
      return s.currentSceneCollection === a.name ? { active: true, tone: 'accent', sub: 'SEÇİLİ' } : none;
    default:
      return none;
  }
}

/**
 * Bilgisayar tuşlarının canlı durumu (StudioHub'dan). Bilgisayar ses tuşu değilse null döner; o zaman OBS durumu geçerlidir.
 */
export function pcButtonState(b: DeckButton, h: HubState): ButtonState | null {
  const a = b.actions.find((x) => x.type !== 'delay');
  if (!a) return null;
  if (a.type === 'pcVolume') {
    if (b.showState === false || b.spacer || h.status !== 'connected' || !h.volume) return { active: false };
    const { level, muted } = h.volume;
    const muteKey = a.mode === 'toggleMute' || a.mode === 'mute' || a.mode === 'unmute';
    if (muted) return muteKey ? { active: true, tone: 'live', sub: 'SESSİZ' } : { active: true, tone: 'warning', sub: 'SESSİZ' };
    return muteKey ? { active: false } : { active: false, sub: `%${level}` };
  }
  if (a.type === 'pcAppAudio') {
    if (b.showState === false || b.spacer || h.status !== 'connected') return { active: false };
    const item = h.appAudio.find((x) => x.app.toLowerCase() === a.app.toLowerCase() || x.title.toLowerCase() === a.app.toLowerCase());
    if (!item) return { active: false };
    const muteKey = a.mode === 'toggleMute' || a.mode === 'mute' || a.mode === 'unmute';
    if (item.muted) return muteKey ? { active: true, tone: 'live', sub: 'SESSİZ' } : { active: true, tone: 'warning', sub: 'SESSİZ' };
    return muteKey ? { active: false } : { active: false, sub: `%${item.level}` };
  }
  return null;
}

/** Durumu OBS'ten okunması gereken bağlamaları toplar. */
export function collectBindings(buttons: DeckButton[]) {
  const items: { scene: string; source: string }[] = [];
  const filters: { source: string; filter: string }[] = [];
  for (const b of buttons) {
    if (b.showState === false) continue;
    const a = b.actions.find((x) => x.type !== 'delay');
    if (a?.type === 'sourceVisibility' && a.scene && a.source) items.push({ scene: a.scene, source: a.source });
    if (a?.type === 'filter' && a.source && a.filter) {
      try {
        filters.push({ source: obsClient.resolveInput(a.source), filter: a.filter });
      } catch {}
    }
  }
  return { items, filters };
}
