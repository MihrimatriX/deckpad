// OBS istemcisini ve buton yürütücüsünü sahte bir OBS sunucusuna karşı uçtan uca test eder.
// Çalıştırma: npm test
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { obsClient } from '../src/obs/client';
import { useObs } from '../src/obs/store';
import { parseObsQr } from '../src/obs/qr';
import { buttonState, runButton } from '../src/deck/run';
import { pageIcon, pageShowsPreview, studioOnly, type DeckButton } from '../src/deck/model';
import { deckKey, deckSyncStep, mergeHubDeck, renameObsName, syncAutoButtons, validateProfile } from '../src/deck/ops';
import { defaultProfile, sceneButtons, sceneOf } from '../src/deck/defaults';
import { MockObs } from './mock-obs';
import { meterPos, nextMeter, useMeters } from '../src/obs/meters';
import { channelTitle, dbToPos, formatDb, mixerChannels, posToDb } from '../src/deck/mixer';
import { healthWarnings } from '../src/obs/health';

const PORT = 45455;
const PASS = 'gizli-şifre';
const ctx = { goToPage: (_: string) => {} };

async function waitFor(cond: () => boolean, ms = 4000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error('Zaman aşımı: ' + cond.toString());
    await new Promise((r) => setTimeout(r, 20));
  }
}

const btn = (actions: DeckButton['actions'], extra: Partial<DeckButton> = {}): DeckButton => ({
  id: 'b',
  label: 't',
  color: '#000',
  actions,
  ...extra,
});

let obs: MockObs;

describe('DeckPad ↔ OBS', () => {
  before(() => {
    obs = new MockObs(PORT, PASS);
  });
  after(async () => {
    await obsClient.stop();
    await obs.close();
  });

  test('yanlış şifre: hata verir ve tekrar denemez', async () => {
    obsClient.start({ host: '127.0.0.1', port: PORT, password: 'yanlis' });
    await waitFor(() => useObs.getState().status === 'error');
    assert.equal(useObs.getState().error, 'Şifre yanlış');
    await new Promise((r) => setTimeout(r, 1500));
    assert.equal(useObs.getState().status, 'error');
  });

  test('doğru şifreyle bağlanır ve durumu senkronlar', async () => {
    obsClient.start({ host: '127.0.0.1', port: PORT, password: PASS });
    await waitFor(() => useObs.getState().status === 'connected');
    const s = useObs.getState();
    assert.equal(s.obsVersion, '31.1.0');
    assert.deepEqual(s.scenes, ['Başlıyoruz', 'Kamera', 'Oyun'], 'sahneler OBS arayüzündeki sırada');
    assert.equal(s.programScene, 'Kamera');
    assert.equal(s.specialInputs.mic1, 'Mic/Aux');
    assert.deepEqual(Object.keys(s.muted).sort(), ['Alkış', 'Desktop Audio', 'Mic/Aux'], 'sadece ses kaynakları');
    assert.deepEqual(s.transitions, ['Fade', 'Cut', 'Stinger']);
    assert.equal(s.replayBuffer.available, false);
  });

  test('kayıt butonu: başlatır, durum kırmızı yanar, duraklatma turuncu olur', async () => {
    const rec = btn([{ type: 'record', mode: 'toggle' }]);
    const pause = btn([{ type: 'recordPause', mode: 'toggle' }]);
    assert.deepEqual(await runButton(rec, ctx), []);
    await waitFor(() => useObs.getState().record.active);
    assert.equal(buttonState(rec, useObs.getState()).tone, 'live');
    await runButton(pause, ctx);
    await waitFor(() => useObs.getState().record.paused);
    assert.equal(buttonState(rec, useObs.getState()).tone, 'warning');
    assert.equal(buttonState(pause, useObs.getState()).iconOverride, 'play');
    await runButton(pause, ctx);
    await waitFor(() => !useObs.getState().record.paused);
    await runButton(rec, ctx);
    await waitFor(() => !useObs.getState().record.active);
  });

  test('makro: sahne + bekle + mikrofon tek batch, sırayla ve beklemeyle çalışır', async () => {
    obs.log = [];
    const macro = btn([
      { type: 'scene', scene: 'Oyun' },
      { type: 'delay', ms: 300 },
      { type: 'mute', input: '$mic1', mode: 'toggle' },
    ]);
    const t0 = Date.now();
    assert.deepEqual(await runButton(macro, ctx), []);
    assert.ok(Date.now() - t0 >= 280, 'bekleme uygulandı');
    assert.deepEqual(
      obs.log.map((l) => l.type),
      ['SetCurrentProgramScene', 'Sleep', 'ToggleInputMute'],
    );
    assert.equal(obs.log[2].data.inputName, 'Mic/Aux', '$mic1 gerçek ada çözüldü');
    await waitFor(() => useObs.getState().programScene === 'Oyun' && useObs.getState().muted['Mic/Aux'] === true);
    const micBtn = btn([{ type: 'mute', input: '$mic1', mode: 'toggle' }], { icon: 'mic' });
    const st = buttonState(micBtn, useObs.getState());
    assert.equal(st.tone, 'live');
    assert.equal(st.iconOverride, 'mic-off');
    assert.equal(buttonState(btn([{ type: 'scene', scene: 'Oyun' }]), useObs.getState()).sub, 'YAYINDA');
  });

  test('mikser: düzeyler okunur, kaydırıcı yazar, olay durumu günceller', async () => {
    const s = useObs.getState();
    assert.equal(s.volumes['Desktop Audio'], 0);
    assert.equal(s.volumes['Webcam'], undefined, 'sesi olmayan kaynak mikserde yok');
    await obsClient.setInputVolumeDb('Desktop Audio', -12.5);
    await waitFor(() => useObs.getState().volumes['Desktop Audio'] === -12.5);
    await obsClient.setInputVolumeDb('Desktop Audio', -400);
    await waitFor(() => useObs.getState().volumes['Desktop Audio'] === -100);
    const ch = mixerChannels(s.inputs, s.muted, s.specialInputs, ['Alkış']);
    assert.deepEqual(
      ch.map((c) => c.name),
      ['Desktop Audio', 'Mic/Aux'],
      'genel aygıtlar başta, ses efekti gizli',
    );
  });

  test('ses ölçerleri: yalnız istenince abone olur, olaylar depoya düşer', async () => {
    assert.equal(obs.metersSubscribed, false, 'başta ölçer aboneliği yok');
    await obsClient.setMeters(true);
    await waitFor(() => obs.metersSubscribed);
    obs.emitMeters([{ inputName: 'Mic/Aux', inputLevelsMul: [[0.1, 0.5, 0.1], [0.05, 0.2, 0.05]] }]);
    await waitFor(() => !!useMeters.getState().levels['Mic/Aux']);
    const [l, r] = useMeters.getState().levels['Mic/Aux'];
    assert.ok(Math.abs(l.level - -20) < 0.01, 'çarpan 0.1 → -20 dB');
    assert.ok(Math.abs(l.hold - 20 * Math.log10(0.5)) < 0.01, 'tepe göstergesi');
    assert.ok(r.level < l.level);
    await obsClient.setMeters(false);
    await waitFor(() => !obs.metersSubscribed);
    assert.deepEqual(useMeters.getState().levels, {}, 'kapanınca ölçerler temizlenir');
  });

  test('sahne görüntüleri tek batch\'te gelir, olmayan sahne atlanır', async () => {
    const got = await obsClient.screenshots(['Kamera', 'Oyun', 'Yok böyle sahne'], 192);
    assert.deepEqual(Object.keys(got).sort(), ['Kamera', 'Oyun']);
    assert.match(got.Kamera, /^data:image\/(png|jpeg);base64,/);
  });

  test('stüdyo modu: açılınca önizleme okunur, geçiş önizlemeyi yayına alır', async () => {
    const program = obs.state.programScene;
    obs.state.previewScene = obs.state.scenes.find((x) => x !== program)!;
    const preview = obs.state.previewScene;
    try {
      await obsClient.call('SetStudioModeEnabled', { studioModeEnabled: true });
      await waitFor(() => useObs.getState().studioMode && useObs.getState().previewScene === preview);
      await obsClient.call('TriggerStudioModeTransition');
      await waitFor(() => useObs.getState().programScene === preview && useObs.getState().previewScene === program);
    } finally {
      await obsClient.call('SetStudioModeEnabled', { studioModeEnabled: false });
      await waitFor(() => !useObs.getState().studioMode);
      await obsClient.call('SetCurrentProgramScene', { sceneName: program });
      await waitFor(() => useObs.getState().programScene === program);
    }
  });

  test('kaynak göster/gizle: mevcut durumu okuyup tersine çevirir', async () => {
    const logo = btn([{ type: 'sourceVisibility', scene: 'Kamera', source: 'Logo', mode: 'toggle' }]);
    await obsClient.watchBindings([{ scene: 'Kamera', source: 'Logo' }], []);
    assert.equal(useObs.getState().sceneItems['Kamera::Logo'], false);
    assert.deepEqual(await runButton(logo, ctx), []);
    await waitFor(() => useObs.getState().sceneItems['Kamera::Logo'] === true);
    assert.equal(obs.state.items.Kamera[1].enabled, true);
    assert.equal(buttonState(logo, useObs.getState()).active, true);
    await runButton(logo, ctx);
    await waitFor(() => useObs.getState().sceneItems['Kamera::Logo'] === false);
  });

  test('ad değişimi ve silinip yeniden eklenen kaynak: göster/gizle doğru öğeye gider', async () => {
    const vis = (scene: string, source: string) => btn([{ type: 'sourceVisibility', scene, source, mode: 'toggle' }]);
    const before = obs.state.items.Oyun[0].enabled;
    await runButton(vis('Oyun', 'Webcam'), ctx);
    assert.equal(obs.state.items.Oyun[0].enabled, !before);

    // Kaynak silinip yeniden eklendi: OBS yeni kimlik verir.
    obs.state.items.Oyun = [{ id: 9, source: 'Webcam', enabled: true }];
    obs.emit('SceneItemRemoved', { sceneName: 'Oyun', sceneUuid: '', sourceName: 'Webcam', sourceUuid: '', sceneItemId: 1 });
    obs.emit('SceneItemCreated', { sceneName: 'Oyun', sceneUuid: '', sourceName: 'Webcam', sourceUuid: '', sceneItemId: 9, sceneItemIndex: 0 });
    await waitFor(() => useObs.getState().sceneItems['Oyun::Webcam'] === undefined);
    assert.deepEqual(await runButton(vis('Oyun', 'Webcam'), ctx), []);
    assert.equal(obs.state.items.Oyun[0].enabled, false);
    await waitFor(() => useObs.getState().sceneItems['Oyun::Webcam'] === false);

    // Sahne adı değişti: tuşlar haberdar edilir, bilinen durum yeni ada taşınır.
    const renames: string[][] = [];
    obsClient.onRename = (a, b) => {
      renames.push([a, b]);
      assert.ok(!useObs.getState().scenes.includes(b), 'tuşlar sahne listesinden önce güncellenir');
    };
    const rename = (from: string, to: string) => {
      obs.state.scenes = obs.state.scenes.map((x) => (x === from ? to : x));
      obs.state.items[to] = obs.state.items[from];
      delete obs.state.items[from];
      obs.emit('SceneNameChanged', { sceneUuid: '', oldSceneName: from, sceneName: to });
    };
    rename('Oyun', 'Oyun 2');
    await waitFor(() => useObs.getState().scenes.includes('Oyun 2'));
    assert.deepEqual(renames, [['Oyun', 'Oyun 2']]);
    assert.equal(useObs.getState().sceneItems['Oyun 2::Webcam'], false);
    assert.deepEqual(await runButton(vis('Oyun 2', 'Webcam'), ctx), []);
    assert.equal(obs.state.items['Oyun 2'][0].enabled, true);
    obsClient.onRename = undefined;
    rename('Oyun 2', 'Oyun');
    await waitFor(() => useObs.getState().scenes.includes('Oyun'));
  });

  test('filtre aç/kapat ve olayla durum güncellemesi', async () => {
    const blur = btn([{ type: 'filter', source: 'Webcam', filter: 'Blur', mode: 'toggle' }]);
    assert.deepEqual(await runButton(blur, ctx), []);
    await waitFor(() => useObs.getState().filters['Webcam::Blur'] === true);
    assert.equal(buttonState(blur, useObs.getState()).sub, 'AÇIK');
  });

  test('medya: bitmiş sesi baştan oynatır, slaytta sonraki', async () => {
    obs.log = [];
    await runButton(btn([{ type: 'media', input: 'Alkış', mode: 'playPause' }]), ctx);
    await runButton(btn([{ type: 'media', input: 'Slaytlar', mode: 'next' }]), ctx);
    assert.deepEqual(
      obs.log.map((l) => l.data.mediaAction),
      ['OBS_WEBSOCKET_MEDIA_INPUT_ACTION_RESTART', 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_NEXT'],
    );
  });

  test('bildirim: tuşu kilitlemeden yazar, üst üste gelince eski temizleyiciyi iptal eder ve anlık sorar', async () => {
    obs.log = [];
    const t0 = Date.now();
    assert.deepEqual(await runButton(btn([{ type: 'notify', text: 'İlk', seconds: 0.12 }]), ctx), []);
    assert.ok(Date.now() - t0 < 80, 'bildirim tuşu kilitlemez');
    await new Promise((r) => setTimeout(r, 60));
    // İkinci bildirim birincinin temizleyicisini iptal etmeli.
    assert.deepEqual(await runButton(btn([{ type: 'notify', text: 'İkinci', seconds: 0.25 }]), ctx), []);
    await new Promise((r) => setTimeout(r, 100));
    assert.deepEqual(
      obs.log.map((l) => l.data?.inputSettings?.text),
      ['İlk', 'İkinci'],
      'ilk zamanlayıcı ikincisini erken silmedi',
    );
    await waitFor(() => obs.log.length === 3 && obs.log[2].data?.inputSettings?.text === '', 1000);

    // "Basınca yazı sor" kipi
    obs.log = [];
    await runButton(btn([{ type: 'notify', text: '', seconds: 0.1, prompt: true }]), {
      ...ctx,
      promptText: async () => 'Canlı mesaj',
    });
    assert.equal(obs.log[0]?.data?.inputSettings?.text, 'Canlı mesaj');
    await waitFor(() => obs.log.length === 2 && obs.log[1].data?.inputSettings?.text === '', 1000);
  });

  test('yeni OBS eylemleri: göreceli ses (±dB), monitörleme, profil, koleksiyon, ekran görüntüsü', async () => {
    obs.log = [];
    await obsClient.setInputVolumeDb('Mic/Aux', -10);
    await waitFor(() => useObs.getState().volumes['Mic/Aux'] === -10);
    const stepUp = btn([{ type: 'volumeStep', input: '$mic1', deltaDb: 3 }]);
    assert.deepEqual(await runButton(stepUp, ctx), []);
    await waitFor(() => useObs.getState().volumes['Mic/Aux'] === -7);
    assert.equal(buttonState(stepUp, useObs.getState()).sub, '-7 dB');

    const mon = btn([{ type: 'monitor', input: '$mic1', mode: 'toggle' }]);
    assert.equal(buttonState(mon, useObs.getState()).active, false);
    assert.deepEqual(await runButton(mon, ctx), []);
    await waitFor(() => useObs.getState().monitors['Mic/Aux'] === 'OBS_MONITORING_TYPE_MONITOR_AND_OUTPUT');
    assert.equal(buttonState(mon, useObs.getState()).sub, 'MONİTÖR');

    const prof = btn([{ type: 'profile', name: 'Kayıt' }]);
    assert.deepEqual(await runButton(prof, ctx), []);
    await waitFor(() => useObs.getState().currentProfile === 'Kayıt');
    assert.equal(buttonState(prof, useObs.getState()).sub, 'SEÇİLİ');

    const col = btn([{ type: 'sceneCollection', name: 'Ders' }]);
    assert.deepEqual(await runButton(col, ctx), []);
    await waitFor(() => useObs.getState().currentSceneCollection === 'Ders');
    assert.equal(buttonState(col, useObs.getState()).sub, 'SEÇİLİ');

    obs.log = [];
    assert.deepEqual(await runButton(btn([{ type: 'screenshot' }]), ctx), []);
    const shot = obs.log.find((l) => l.type === 'SaveSourceScreenshot');
    assert.ok(shot, 'SaveSourceScreenshot gönderildi');
    assert.match(shot!.data.imageFilePath, /^\/tmp\/obs-kayit\/deckpad-.*\.png$/);
  });

  test('çift eylem: kısa basış ve uzun basış ayrı çalışır', async () => {
    obs.log = [];
    const dual = btn([{ type: 'scene', scene: 'Oyun' }], {
      longPressActions: [{ type: 'scene', scene: 'Kamera' }],
    });
    assert.deepEqual(await runButton(dual, ctx), []);
    await waitFor(() => useObs.getState().programScene === 'Oyun');
    assert.deepEqual(await runButton(dual, ctx, { longPress: true }), []);
    await waitFor(() => useObs.getState().programScene === 'Kamera');
  });

  test('geçiş ve süre, studio mode', async () => {
    obs.log = [];
    await runButton(btn([{ type: 'transition', name: 'Cut', durationMs: 500 }, { type: 'studioMode', mode: 'toggle' }]), ctx);
    assert.deepEqual(obs.log.map((l) => l.type), ['SetCurrentSceneTransition', 'SetCurrentSceneTransitionDuration', 'SetStudioModeEnabled']);
    await waitFor(() => useObs.getState().currentTransition === 'Cut' && useObs.getState().studioMode);
  });

  test('hatalar kullanıcıya döner, sonraki adımlar yine çalışır', async () => {
    obs.log = [];
    const errors = await runButton(
      btn([
        { type: 'scene', scene: 'Olmayan Sahne' },
        { type: 'mute', input: 'Desktop Audio', mode: 'toggle' },
      ]),
      ctx,
    );
    assert.equal(errors.length, 1);
    assert.match(errors[0], /Olmayan Sahne/);
    assert.ok(obs.log.some((l) => l.type === 'ToggleInputMute'));
  });

  test('sayfa eylemi yerelde çalışır', async () => {
    let page = '';
    await runButton(btn([{ type: 'page', pageId: 'p2' }]), { goToPage: (id) => (page = id) });
    assert.equal(page, 'p2');
  });

  test('yayın: istatistik ve bit hızı hesaplanır', async () => {
    await runButton(btn([{ type: 'stream', mode: 'toggle' }]), ctx);
    await waitFor(() => useObs.getState().stream.active);
    await waitFor(() => (useObs.getState().stream.kbps ?? 0) > 0, 5000);
    const kbps = useObs.getState().stream.kbps!;
    assert.ok(kbps > 5000 && kbps < 7000, `750 KB/sn ≈ 6000 kb/sn, ölçülen ${kbps}`);
    assert.ok(useObs.getState().stats?.fps === 60);
  });

  test('istek yanıtlanmadan bağlantı koparsa tuş hata döner, kilitli kalmaz', async () => {
    obs.frozen = true;
    const pending = runButton(btn([{ type: 'scene', scene: 'Oyun' }]), ctx);
    await new Promise((r) => setTimeout(r, 100));
    obs.drop();
    assert.match((await pending)[0], /koptu/);
    obs.frozen = false;
    await waitFor(() => useObs.getState().status === 'connected', 8000);
  });

  test('durum okunurken kopan bağlantı yeniden denenir', async () => {
    obs.drop();
    await waitFor(() => useObs.getState().status !== 'connected');
    obs.frozen = true;
    // İstemci yeniden tanıtıldı ama ilk durum isteği yanıtsız: bağlantı tam bu sırada kopar.
    await waitFor(() => obs.subs.size > 0 && obsClient.connected, 8000);
    assert.equal(useObs.getState().status, 'connecting');
    obs.drop();
    await waitFor(() => useObs.getState().status === 'error');
    obs.frozen = false;
    await waitFor(() => useObs.getState().status === 'connected', 8000);
  });

  test('yanıt vermeyen OBS "Bağlı" görünmez, yanıt verince yeniden bağlanır', async () => {
    const limit = obsClient.maxSilentTicks;
    obsClient.maxSilentTicks = 3;
    try {
      // Yanıt gelirken sınır aşılmaz.
      await new Promise((r) => setTimeout(r, 5000));
      assert.equal(useObs.getState().status, 'connected');
      obs.frozen = true;
      await waitFor(() => useObs.getState().status !== 'connected', 8000);
      obs.frozen = false;
      await waitFor(() => useObs.getState().status === 'connected', 8000);
    } finally {
      obs.frozen = false;
      obsClient.maxSilentTicks = limit;
    }
  });

  test('OBS kapanıp açılınca kendiliğinden yeniden bağlanır', async () => {
    await obs.close();
    await waitFor(() => useObs.getState().status !== 'connected');
    obs = new MockObs(PORT, PASS);
    await waitFor(() => useObs.getState().status === 'connected', 8000);
    assert.equal(useObs.getState().programScene, 'Kamera', 'yeni sunucunun durumu okundu');
  });
});

describe('yardımcılar', () => {
  test('OBS QR kodu çözülür', () => {
    assert.deepEqual(parseObsQr('obswebsocket://x'), null);
    assert.deepEqual(parseObsQr('obsws://192.168.1.20:4455/abc%20def'), { host: '192.168.1.20', port: 4455, password: 'abc def' });
    assert.deepEqual(parseObsQr('obsws://10.0.0.5:4455'), { host: '10.0.0.5', port: 4455, password: '' });
  });

  test('deste dışa/içe aktarma ve bozuk veri', () => {
    const p = defaultProfile();
    const round = validateProfile(JSON.parse(JSON.stringify(p)));
    assert.equal(round.pages.length, p.pages.length);
    assert.equal(round.pages[0].buttons.length, p.pages[0].buttons.length);
    assert.throws(() => validateProfile({ foo: 1 }));
    const fixed = validateProfile({ pages: [{ name: 'A', cols: 99, buttons: [null, { label: 'x' }] }] });
    assert.equal(fixed.pages[0].cols, 8);
    assert.equal(fixed.pages[0].buttons.length, 1);
    assert.deepEqual(fixed.pages[0].buttons[0].actions, []);
  });

  test('otomatik sayfa: OBS\'teki yeni ad tuş olur, değişiklik yoksa dizi aynen kalır', () => {
    const home = btn([{ type: 'page', pageId: 'ana' }]);
    const page = [home, ...sceneButtons(['Kamera'])];
    assert.equal(syncAutoButtons(page, ['Kamera'], sceneOf, sceneButtons), page, 'değişiklik yoksa aynı dizi döner');
    const next = syncAutoButtons(page, ['Kamera', 'Oyun'], sceneOf, sceneButtons);
    assert.ok(next.includes(home), 'OBS adına bağlı olmayan tuşlar korunur');
    assert.deepEqual(next.map(sceneOf).filter(Boolean), ['Kamera', 'Oyun']);
    assert.equal(syncAutoButtons(page, ['Kamera', 'Oyun'], sceneOf, sceneButtons, ['Kamera', 'Oyun']), page, 'kullanıcının sildiği tuş geri gelmez');
  });
});

test('OBS\'te ad değişince tuşlar yeni adı izler, kullanıcının etiketi korunur', () => {
  const p = defaultProfile();
  p.autoSeen = ['Kamera', 'Oyun'];
  p.pages[1].buttons = [
    ...sceneButtons(['Kamera', 'Oyun']),
    btn([{ type: 'sourceVisibility', scene: 'Kamera', source: 'Logo', mode: 'toggle' }], { label: 'Logom', longPressActions: [{ type: 'scene', scene: 'Kamera' }] }),
  ];
  const r = renameObsName(p, 'Kamera', 'Kamera 1');
  const [cam, game, logo] = r.pages[1].buttons;
  assert.equal(sceneOf(cam), 'Kamera 1');
  assert.equal(cam.label, 'Kamera 1');
  assert.equal(game, p.pages[1].buttons[1], 'ilgisiz tuş aynı nesne kalır');
  assert.equal(logo.label, 'Logom');
  assert.deepEqual(logo.actions[0], { type: 'sourceVisibility', scene: 'Kamera 1', source: 'Logo', mode: 'toggle' });
  assert.deepEqual(logo.longPressActions, [{ type: 'scene', scene: 'Kamera 1' }]);
  assert.deepEqual(r.autoSeen, ['Kamera 1', 'Oyun']);
  assert.equal(renameObsName(p, 'yok', 'x'), p, 'bağlı tuş yoksa profil aynen kalır');
  assert.deepEqual(validateProfile(JSON.parse(JSON.stringify(r))).autoSeen, ['Kamera 1', 'Oyun']);
});

test('bilgisayardan gelen düzen başka profili ezmez', () => {
  const prof = (id: string, name: string) => ({ ...defaultProfile(), id, name });
  const lib = [prof('a', 'Yayın'), prof('b', 'Ders')];
  // Aynı kimlik: o profil güncellenir ve açılır.
  const b2 = prof('b', 'Ders');
  assert.deepEqual(mergeHubDeck(lib, 'a', b2, true), { activeId: 'b', profiles: [lib[0], b2] });
  // Bilinmeyen kimlik, aynı ad: yerel kopyanın yerine geçer (çoğalmaz).
  const c = prof('c', 'Yayın');
  assert.deepEqual(mergeHubDeck(lib, 'a', c, true), { activeId: 'c', profiles: [c, lib[1]] });
  // Tamamen yeni: eklenir, hiçbir profil kaybolmaz.
  const d = prof('d', 'Oyun');
  assert.deepEqual(mergeHubDeck(lib, 'a', d, true), { activeId: 'd', profiles: [...lib, d] });
  // Kimliksiz eski düzen: aktif profil.
  const old = mergeHubDeck(lib, 'a', prof('x', 'Eski'), false);
  assert.equal(old.activeId, 'a');
  assert.deepEqual(old.profiles.map((x) => [x.id, x.name]), [['a', 'Eski'], ['b', 'Ders']]);
});

test('bağlanınca düzen: yalnız bu cihaz değiştiyse gönderilir, bilgisayardaki değiştiyse yüklenir', () => {
  assert.equal(deckSyncStep('A', 'A', undefined), 'same');
  assert.equal(deckSyncStep('A', 'B', 'A'), 'push', 'bağlantı yokken yapılan düzenleme');
  assert.equal(deckSyncStep('B', 'A', 'A'), 'pull', 'başka cihaz düzenlemiş');
  assert.equal(deckSyncStep('B', 'C', 'A'), 'pull', 'ikisi de değişmiş: bilgisayardaki esas');
  assert.equal(deckSyncStep('B', 'C', undefined), 'pull', 'ilk eşitleme: bilgisayardaki esas');
  // JSON'a yazılıp okunan düzen değişmiş sayılmaz.
  const p = { ...defaultProfile(), id: 'a' };
  assert.equal(deckKey(JSON.parse(JSON.stringify(p))), deckKey(p));
});

test('gönderilmemiş düzenleme, bilgisayardaki düzen yüklenirken kopya profil olarak kalır', () => {
  const prof = (id: string, name: string) => ({ ...defaultProfile(), id, name });
  const lib = [prof('a', 'Yayın'), prof('b', 'Ders')];
  const a2 = prof('a', 'Yayın');
  const r = mergeHubDeck(lib, 'a', a2, true, ['a']);
  assert.equal(r.activeId, 'a');
  assert.equal(r.kept, 'Yayın (bu cihazdaki)');
  assert.deepEqual(r.profiles.map((x) => x.name), ['Yayın', 'Yayın (bu cihazdaki)', 'Ders']);
  assert.equal(r.profiles[0], a2);
  assert.equal(r.profiles[1].pages, lib[0].pages, 'kopya eski düzeni taşır');
  assert.notEqual(r.profiles[1].id, 'a');
  // Başka profilin düzenlemesi ya da aynı içerik kopya üretmez.
  assert.equal(mergeHubDeck(lib, 'a', a2, true, ['b']).profiles.length, 2);
  assert.equal(mergeHubDeck(lib, 'a', { ...lib[0] }, true, ['a']).profiles.length, 2);
});

test('sohbet sayfası: türü ve kanalı içe aktarmada korunur, tuş taşınamaz', async () => {
  const { addPage, transferButton } = await import('../src/deck/ops');
  const { profile, id } = addPage(defaultProfile(), 'Sohbet', 'chat');
  profile.pages.at(-1)!.channel = 'kanal';
  const pg = validateProfile(JSON.parse(JSON.stringify(profile))).pages.at(-1)!;
  assert.deepEqual([pg.kind, pg.channel, pageIcon(pg, profile, 5)], ['chat', 'kanal', 'chatbubbles']);
  assert.equal(transferButton(profile, profile.pages[0].id, profile.pages[0].buttons[0].id, id), profile);
});

test('mikserde OBS\'in İngilizce adları Türkçe görünür, kullanıcının adı korunur', () => {
  assert.equal(channelTitle('Desktop Audio'), 'Masaüstü sesi');
  assert.equal(channelTitle('Mic/Aux'), 'Mikrofon');
  assert.equal(channelTitle('Mic/Aux 2'), 'Mikrofon 2');
  assert.equal(channelTitle('Rode NT-USB'), 'Rode NT-USB');
  assert.equal(channelTitle('Desktop Audio Yedek'), 'Desktop Audio Yedek');
});

test('yayın sağlığı: sorun yoksa uyarı yok, varsa ne olduğu yazılır', () => {
  const ok = { cpu: 12, fps: 60, renderSkipped: 0, renderTotal: 1000, outputSkipped: 1, outputTotal: 1000 };
  assert.deepEqual(healthWarnings({ stats: ok, stream: { active: true, dropped: 0 } }), []);
  assert.deepEqual(healthWarnings({ stats: undefined, stream: { active: false } }), []);
  assert.deepEqual(
    healthWarnings({ stats: { ...ok, cpu: 91.6, outputSkipped: 20 }, stream: { active: true, dropped: 12 } }),
    ['CPU %92', 'Kodlayıcı yetişmiyor', 'Ağ: 12 kare düştü'],
  );
  assert.deepEqual(healthWarnings({ stats: ok, stream: { active: false, dropped: 5 } }), [], 'yayın kapalıyken ağ uyarısı yok');
});

test('mikser fader eğrisi ve dB yazımı', () => {
  assert.equal(posToDb(0), -100);
  assert.equal(posToDb(1), 0);
  assert.ok(Math.abs(posToDb(0.5) + 18.06) < 0.1, 'orta nokta ≈ -18 dB');
  for (const db of [-60, -18, -6, 0]) assert.ok(Math.abs(posToDb(dbToPos(db)) - db) < 1e-9);
  assert.equal(dbToPos(6), 1, '0 dB üstü sona yapışır');
  assert.equal(dbToPos(-100), 0);
  assert.equal(formatDb(-100), '-∞');
  assert.equal(formatDb(-12.54), '-12,5 dB');
  assert.equal(formatDb(0), '0,0 dB');
  assert.equal(formatDb(3), '+3,0 dB');
  assert.equal(formatDb(undefined), '—');
});

test('mikser sayfası: varsayılan destede var, içe aktarmada türü korunur', () => {
  const p = defaultProfile();
  const mixer = p.pages.find((pg) => pg.kind === 'mixer');
  assert.ok(mixer, 'varsayılan destede mikser sayfası');
  const round = validateProfile(JSON.parse(JSON.stringify(p)));
  assert.equal(round.pages.find((pg) => pg.id === mixer!.id)?.kind, 'mixer');
  const bogus = validateProfile({ pages: [{ id: 'x', name: 'X', kind: 'tuhaf', buttons: [] }] });
  assert.equal(bogus.pages[0].kind, undefined);
});

test('sade varsayılan deste: beş sayfa, sayfaya götüren tuş yok, simgeler içe aktarmada korunur', () => {
  const p = defaultProfile();
  assert.deepEqual(p.pages.map((pg) => pg.name), ['Ana', 'Sahneler', 'Efektler', 'Mikser', 'Bilgisayar']);
  assert.ok(p.pages[0].buttons.length <= 8, 'ana sayfada en çok sekiz tuş');
  const nav = p.pages.flatMap((pg) => pg.buttons).filter((b) => b.actions.some((a) => a.type === 'page'));
  assert.equal(nav.length, 0, 'sayfa geçişi alt sekmeden');
  const round = validateProfile(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(round.pages.map((pg, i) => pageIcon(pg, round, i)), ['home', 'albums', 'musical-notes', 'options', 'desktop']);
  // Simgesi seçilmemiş eski destede sayfa türünden çıkarılır.
  const old = validateProfile({ ...p, pages: p.pages.map(({ icon: _i, ...pg }) => pg) });
  assert.deepEqual(old.pages.map((pg, i) => pageIcon(pg, old, i)), ['home', 'albums', 'musical-notes', 'options', 'grid']);
});

test('"Yayına al" gibi tuşlar yalnız stüdyo modunda görünür', () => {
  assert.equal(studioOnly(btn([{ type: 'studioTransition' }])), true);
  assert.equal(studioOnly(btn([{ type: 'delay', ms: 100 }, { type: 'studioTransition' }])), true);
  assert.equal(studioOnly(btn([{ type: 'studioTransition' }, { type: 'record', mode: 'toggle' }])), false, 'karışık tuş hep görünür');
  assert.equal(studioOnly(btn([{ type: 'studioMode', mode: 'toggle' }])), false);
  assert.equal(studioOnly(btn([])), false);
});

test('canlı önizleme: yalnız Sahneler sayfasında kendiliğinden açık, seçim içe aktarmada korunur', () => {
  const p = defaultProfile();
  const scenes = p.pages.find((pg) => pg.id === p.autoScenesPageId)!;
  const home = p.pages[0];
  const mixer = p.pages.find((pg) => pg.kind === 'mixer')!;
  assert.equal(pageShowsPreview(scenes, p), true);
  assert.equal(pageShowsPreview(home, p), home.id === p.autoScenesPageId);
  assert.equal(pageShowsPreview({ ...mixer, preview: true }, p), false, 'mikserde önizleme yok');
  const edited = { ...p, pages: p.pages.map((pg) => (pg.id === scenes.id ? { ...pg, preview: false } : pg.id === home.id ? { ...pg, preview: true } : pg)) };
  const round = validateProfile(JSON.parse(JSON.stringify(edited)));
  assert.equal(pageShowsPreview(round.pages.find((pg) => pg.id === scenes.id)!, round), false);
  assert.equal(pageShowsPreview(round.pages.find((pg) => pg.id === home.id)!, round), true);
  assert.equal(validateProfile({ pages: [{ id: 'x', preview: 'evet', buttons: [] }] }).pages[0].preview, undefined);
});

test('ölçer: tepe göstergesi yavaş düşer, çubuk -60 dB ile 0 arası', () => {
  const a = nextMeter(undefined, [[0.5, 1, 0.5]], 0);
  assert.equal(a[0].hold, 0);
  const b = nextMeter(a, [[0.001, 0.001, 0.001]], 500);
  assert.equal(b[0].level, -60);
  assert.ok(Math.abs(b[0].hold - -10) < 1e-9, 'yarım saniyede 10 dB düşer');
  assert.equal(nextMeter(b, [[0, 0, 0]], 10000)[0].hold, -60);
  assert.equal(meterPos(-60), 0);
  assert.equal(meterPos(0), 1);
  assert.equal(meterPos(-30), 0.5);
  assert.equal(nextMeter(undefined, [[0.1, 0.1], [0.1, 0.1], [0.1, 0.1]], 0).length, 2, 'en çok iki kanal');
});

test('akıllı tuşlar: geri sayım ve sayaç yerelde çalışır, OBS yazıcısını besler, uzun basış sıfırlar', async () => {
  const { clearWidgets, formatClock, setWidgetObsWriter, tickTimers, useWidgets, widgetButtonState } = await import('../src/deck/widgets');
  clearWidgets();
  const written: [string, string][] = [];
  setWidgetObsWriter((src, txt) => written.push([src, txt]));
  try {
    assert.equal(formatClock(300_000), '05:00');
    assert.equal(formatClock(3_661_000), '1:01:01');

    const timerBtn: DeckButton = {
      id: 'tm1',
      label: 'Ara',
      color: '#000',
      actions: [{ type: 'timer', mode: 'countdown', seconds: 10, obsSource: 'Bildirim', format: 'Ara: {t}', doneText: '' }],
    };
    assert.equal(widgetButtonState(timerBtn, useWidgets.getState())?.sub, '00:10');
    await runButton(timerBtn, ctx);
    assert.equal(written.at(-1)?.[1], 'Ara: 00:10');
    const t0 = useWidgets.getState().timers.tm1.lastTickAt!;
    tickTimers(t0 + 4000);
    assert.equal(widgetButtonState(timerBtn, useWidgets.getState())?.sub, '00:06');
    assert.equal(widgetButtonState(timerBtn, useWidgets.getState())?.tone, 'live', 'son 10 sn kırmızı');
    tickTimers(t0 + 11000);
    assert.equal(widgetButtonState(timerBtn, useWidgets.getState())?.sub, 'BİTTİ');
    assert.equal(written.at(-1)?.[1], '', 'bitince doneText yazılır');
    await runButton(timerBtn, ctx, { longPress: true });
    assert.equal(useWidgets.getState().timers.tm1, undefined);

    const cntBtn: DeckButton = {
      id: 'c1',
      label: 'Sayaç',
      color: '#000',
      actions: [{ type: 'counter', step: 1, obsSource: 'Bildirim', format: 'Ölüm: {n}' }],
    };
    await runButton(cntBtn, ctx);
    await runButton(cntBtn, ctx);
    assert.equal(widgetButtonState(cntBtn, useWidgets.getState())?.sub, '2');
    assert.equal(written.at(-1)?.[1], 'Ölüm: 2');
    await runButton(cntBtn, ctx, { longPress: true });
    assert.equal(widgetButtonState(cntBtn, useWidgets.getState())?.sub, '0');
    assert.equal(written.at(-1)?.[1], 'Ölüm: 0');
  } finally {
    setWidgetObsWriter(null);
    clearWidgets();
  }
});

test('ops & hazır desteler: removePage autoSfxPageId temizler, transferButton taşır, hazır desteler geçerli', async () => {
  const { removePage, transferButton } = await import('../src/deck/ops');
  const { DECK_PRESETS } = await import('../src/deck/presets');

  const p = defaultProfile();
  const sfxId = p.autoSfxPageId!;
  assert.equal(removePage(p, sfxId).autoSfxPageId, undefined, 'Efektler silinince autoSfxPageId temizlenir');

  const homeId = p.pages[0].id;
  const pcId = p.pages[4].id;
  const firstBtn = p.pages[0].buttons[0];
  const moved = transferButton(p, homeId, firstBtn.id, pcId, false);
  assert.equal(moved.pages[0].buttons.some((b) => b.id === firstBtn.id), false);
  assert.equal(moved.pages[4].buttons.some((b) => b.id === firstBtn.id), true);

  assert.equal(DECK_PRESETS.length, 3);
  for (const preset of DECK_PRESETS) {
    const prof = validateProfile(JSON.parse(JSON.stringify(preset.create())));
    assert.ok(prof.id);
    assert.ok(prof.pages.length >= 3 && prof.pages.length <= 5, `${preset.id} en çok 5 sekme`);
  }
});
