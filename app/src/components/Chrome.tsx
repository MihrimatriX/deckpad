import Ionicons from '@expo/vector-icons/Ionicons';
import { Fragment, useEffect, useRef, type ReactNode } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { AccessibilityInfo, Animated, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { pageIcon } from '../deck/model';
import { addPage, useDeck } from '../deck/store';
import { useHub } from '../hub/client';
import { healthWarnings } from '../obs/health';
import { useObs } from '../obs/store';
import { useShallow } from 'zustand/react/shallow';
import { useSettings } from '../settings';
import { font, navy, space } from '../theme';
import { Btn, IconBtn, Keycap } from './ui';

// ---------- Üst çubuk: cihazın durum ekranı ----------

export function TopBar({
  onConnect,
  onSettings,
  onPageSettings,
  onAddButton,
}: {
  onConnect: () => void;
  onSettings: () => void;
  onPageSettings: () => void;
  onAddButton: () => void;
}) {
  const editing = useDeck((s) => s.editing);
  const setEditing = useDeck((s) => s.setEditing);
  const undo = useDeck((s) => s.undo);
  const canUndo = useDeck((s) => s.history.length > 0);

  if (editing) {
    return (
      <View style={styles.bar}>
        <View style={[styles.display, styles.editDisplay]}>
          <Ionicons name="construct" size={16} color={navy.accent} />
          <View style={{ flex: 1 }}>
            <Text style={styles.editTitle}>Düzenleme</Text>
            <Text style={styles.editHint} numberOfLines={1}>
              Sürükleyerek taşı, dokunarak düzenle
            </Text>
          </View>
        </View>
        <IconBtn icon="arrow-undo" label="Geri al" onPress={undo} color={canUndo ? navy.text : navy.outline} />
        <IconBtn icon="grid-outline" label="Sayfa ayarları" onPress={onPageSettings} />
        <IconBtn icon="add" label="Tuş ekle" onPress={onAddButton} color={navy.accent} size={24} />
        <Btn title="Bitti" onPress={() => setEditing(false)} style={{ width: 76 }} />
      </View>
    );
  }

  return (
    <View style={styles.bar}>
      <StatusDisplay onPress={onConnect} />
      <IconBtn icon="create-outline" label="Düzenle" onPress={() => setEditing(true)} />
      <IconBtn icon="settings-outline" label="Ayarlar" onPress={onSettings} />
    </View>
  );
}

/**
 * Gövdeye gömülü koyu cam ekran. Sade: bağlantı ışığı, yayındaki sahne, sürüyorsa kayıt ve yayın süresi.
 * CPU, FPS gibi ölçümler yalnız bir sorun olduğunda uyarı olarak çıkar (ayrıntı Bağlantı sayfasında);
 * "Ölçümleri hep göster" ayarı açıksa hep görünür.
 */
function StatusDisplay({ onPress }: { onPress: () => void }) {
  const status = useObs((s) => s.status);
  const error = useObs((s) => s.error);
  const record = useObs((s) => s.record);
  const stream = useObs((s) => s.stream);
  const stats = useObs((s) => s.stats);
  const scene = useObs((s) => s.programScene);
  const warnings = useObs(useShallow((s) => (s.status === 'connected' ? healthWarnings(s) : [])));
  const statsAlways = useSettings((s) => s.statsAlways);
  const hub = useHub((h) => h.status);
  const win = useWindowDimensions();
  // Dar ve dikey ekranda (telefon) her şey tek şeride sığmaz; ekran iki satıra çıkar, hiçbir bilgi kaydırmaya gizlenmez.
  const tall = win.width < 560 && win.height > win.width * 1.2;
  const connected = status === 'connected';
  const hubLed = hub === 'connected' ? navy.success : hub === 'error' ? navy.live : navy.warning;

  const led = connected ? navy.success : status === 'error' ? navy.live : status === 'connecting' ? navy.warning : navy.textMuted;
  const title = connected
    ? 'OBS'
    : status === 'connecting'
      ? 'Bağlanıyor'
      : status === 'error'
        ? error ?? 'Bağlanamadı'
        : "OBS'e bağlan";

  const head = (
    <View style={[styles.segment, tall && styles.segmentGrow]} key="head">
      <Led color={led} />
      <Text style={[styles.dispTitle, !connected && { color: status === 'idle' ? navy.accent : led }]} numberOfLines={1}>
        {title}
      </Text>
    </View>
  );
  const pc =
    hub !== 'off' ? (
      <Fragment key="pc">
        <Ionicons name="desktop-outline" size={15} color={hubLed} accessibilityLabel={hub === 'connected' ? 'Bilgisayar bağlı' : 'Bilgisayar bağlı değil'} />
        <Text style={[styles.caption, { color: hub === 'connected' ? navy.text : hubLed }]}>PC</Text>
      </Fragment>
    ) : null;
  const sceneEl =
    connected && scene ? (
      <Fragment key="scene">
        <Ionicons name="film-outline" size={15} color={navy.textMuted} accessibilityLabel="Yayındaki sahne" />
        <Text style={[styles.scene, tall && styles.sceneTall]} numberOfLines={1}>
          {scene}
        </Text>
      </Fragment>
    ) : null;
  const rec =
    connected && record.active ? (
      <Fragment key="rec">
        <Led color={record.paused ? navy.warning : navy.live} blink={!record.paused} />
        <Text style={[styles.caption, { color: record.paused ? navy.warning : navy.live }]}>{record.paused ? 'Duraklatıldı' : 'Kayıt'}</Text>
        <Text style={[styles.time, { color: record.paused ? navy.warning : navy.live }]}>{record.timecode ?? '00:00:00'}</Text>
      </Fragment>
    ) : null;
  const live =
    connected && stream.active ? (
      <Fragment key="live">
        <Ionicons name="radio" size={15} color={navy.live} accessibilityLabel="Canlı yayın" />
        <Text style={[styles.caption, { color: navy.live }]}>Canlı</Text>
        <Text style={[styles.time, { color: navy.live }]}>{stream.timecode ?? '00:00:00'}</Text>
      </Fragment>
    ) : null;
  const warn = warnings.length ? (
    <Fragment key="warn">
      <Ionicons name="warning" size={15} color={navy.warning} accessibilityLabel="Uyarı" />
      <Text style={[styles.value, { color: navy.warning }]} numberOfLines={1}>
        {warnings.join(' · ')}
      </Text>
    </Fragment>
  ) : null;
  const meters =
    connected && statsAlways && stats ? (
      <Fragment key="stats">
        <Text style={styles.caption}>CPU</Text>
        <Text style={styles.value}>%{Math.round(stats.cpu)}</Text>
        <Text style={styles.caption}>FPS</Text>
        <Text style={styles.value}>{Math.round(stats.fps)}</Text>
        {stream.active && stream.kbps !== undefined ? <Text style={styles.value}>{(stream.kbps / 1000).toFixed(1)} Mb/s</Text> : null}
      </Fragment>
    ) : null;

  if (tall) {
    const second = [rec, live, warn, meters].filter(Boolean);
    return (
      <Pressable onPress={onPress} style={[styles.display, styles.displayTall]} accessibilityRole="button" accessibilityLabel="OBS bağlantısı">
        <View style={styles.tallRow}>
          {head}
          {pc ? <Segment>{pc}</Segment> : null}
          {sceneEl ? <Segment grow>{sceneEl}</Segment> : null}
        </View>
        {second.length ? (
          <View style={[styles.tallRow, styles.tallWrap]}>
            {second.map((el, i) => (
              <Segment key={i} first>
                {el}
              </Segment>
            ))}
          </View>
        ) : null}
      </Pressable>
    );
  }

  return (
    <Pressable onPress={onPress} style={styles.display} accessibilityRole="button" accessibilityLabel="OBS bağlantısı">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.displayRow} style={styles.noGrow}>
        {head}
        {pc ? <Segment>{pc}</Segment> : null}
        {sceneEl ? <Segment>{sceneEl}</Segment> : null}
        {rec ? <Segment>{rec}</Segment> : null}
        {live ? <Segment>{live}</Segment> : null}
        {warn ? <Segment>{warn}</Segment> : null}
        {meters ? <Segment>{meters}</Segment> : null}
      </ScrollView>
      {/* Sağ kenar geçişi: şeridin kaydırılabildiğini gösterir */}
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(4,10,24,0)', navy.glass]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.fadeRight}
      />
    </Pressable>
  );
}

function Segment({ children, first, grow }: { children: ReactNode; first?: boolean; grow?: boolean }) {
  return (
    <View style={[styles.segment, grow && styles.segmentGrow]}>
      {first ? null : <View style={styles.divider} />}
      {children}
    </View>
  );
}

/** Durum ışığı. Kayıt sürerken yavaşça yanıp söner. */
function Led({ color, blink }: { color: string; blink?: boolean }) {
  const a = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let loop: Animated.CompositeAnimation | undefined;
    let cancelled = false;
    if (blink) {
      AccessibilityInfo.isReduceMotionEnabled()
        .then((reduce) => {
          if (reduce || cancelled) return;
          loop = Animated.loop(
            Animated.sequence([
              Animated.timing(a, { toValue: 0.25, duration: 600, useNativeDriver: true }),
              Animated.timing(a, { toValue: 1, duration: 600, useNativeDriver: true }),
            ]),
          );
          loop.start();
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
      loop?.stop();
      a.setValue(1);
    };
  }, [blink, a]);
  return <Animated.View style={[styles.led, { backgroundColor: color, shadowColor: color, opacity: a }]} />;
}

// ---------- Alt sayfa seçici ----------

export function PageTabs() {
  const pages = useDeck((s) => s.profile.pages);
  const profile = useDeck((s) => s.profile);
  const pageId = useDeck((s) => s.pageId);
  const setPage = useDeck((s) => s.setPage);
  const editing = useDeck((s) => s.editing);
  const mutate = useDeck((s) => s.mutate);
  // Altı ve daha az sayfa ekrana eşit genişlikte, kaydırmadan sığar (simge üstte, ad altta).
  // Daha fazlası ya da düzenleme sırasında (sayfa ekle düğmeleri) şerit yatay kayar.
  const fixed = !editing && pages.length <= MAX_FIXED_TABS;
  // Yatayda yükseklik değerli: simge adın yanına geçer, sekme alçalır.
  const win = useWindowDimensions();
  const flat = win.width > win.height;

  const tabs = pages.map((p, i) => {
    const on = p.id === pageId;
    const icon = pageIcon(p, profile, i);
    const color = on ? '#fff' : navy.textMuted;
    const body = (
      <>
        <Ionicons name={(on ? icon : outlineOf(icon)) as any} size={fixed && !flat ? 20 : 16} color={color} />
        <Text style={[fixed && !flat ? styles.tabTextFixed : styles.tabText, { color }]} numberOfLines={1}>
          {p.name}
        </Text>
      </>
    );
    return (
      <Pressable
        key={p.id}
        onPress={() => setPage(p.id)}
        accessibilityRole="tab"
        accessibilityLabel={p.name}
        accessibilityState={{ selected: on }}
        style={fixed ? styles.tabFixedWrap : undefined}
      >
        {({ pressed }) =>
          on ? (
            <Keycap color={navy.primary} pressed={pressed} height={3} radius={11} ring={navy.accent} faceStyle={fixed ? [styles.tabFaceFixed, flat && styles.tabFlat] : styles.tabFace}>
              {body}
            </Keycap>
          ) : (
            <View style={[fixed ? [styles.tabOffFixed, flat && styles.tabFlatOff] : styles.tabOff, pressed && { opacity: 0.6 }]}>{body}</View>
          )
        }
      </Pressable>
    );
  });

  if (fixed) {
    return (
      <View style={styles.tabTrack}>
        <View style={styles.tabsFixed} accessibilityRole="tablist">
          {tabs}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.tabTrack}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.noGrow} contentContainerStyle={styles.tabs}>
        {tabs}
        {editing ? (
          <Pressable
            onPress={() => {
              let id = '';
              mutate((p) => {
                const r = addPage(p, `Sayfa ${p.pages.length + 1}`);
                id = r.id;
                return r.profile;
              });
              setPage(id);
            }}
            style={({ pressed }) => [styles.tabOff, styles.tabAdd, pressed && { opacity: 0.6 }]}
          >
            <Ionicons name="add" size={18} color={navy.accent} />
            <Text style={[styles.tabText, { color: navy.accent }]}>Sayfa ekle</Text>
          </Pressable>
        ) : null}
        {editing
          ? SPECIAL_PAGES.filter((sp) => !pages.some((p) => p.kind === sp.kind)).map((sp) => (
              <Pressable
                key={sp.kind}
                onPress={() => {
                  let id = '';
                  mutate((p) => {
                    const r = addPage(p, sp.name, sp.kind);
                    id = r.id;
                    return r.profile;
                  });
                  setPage(id);
                }}
                style={({ pressed }) => [styles.tabOff, styles.tabAdd, pressed && { opacity: 0.6 }]}
              >
                <Ionicons name={sp.icon} size={18} color={navy.accent} />
                <Text style={[styles.tabText, { color: navy.accent }]}>{sp.name} ekle</Text>
              </Pressable>
            ))
          : null}
      </ScrollView>
    </View>
  );
}

/** Seçili olmayan sekmede simgenin çizgi hâli (varsa). */
const outlineOf = (icon: string) => (`${icon}-outline` in Ionicons.glyphMap ? `${icon}-outline` : icon);

/** Desteye en çok bir kez eklenen, tuşsuz sayfalar. */
const SPECIAL_PAGES = [
  { kind: 'mixer', name: 'Mikser', icon: 'options' },
  { kind: 'chat', name: 'Sohbet', icon: 'chatbubbles' },
] as const;

/** Kaydırmadan, eşit genişlikte gösterilen en çok sekme sayısı. */
const MAX_FIXED_TABS = 6;

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: space.md, paddingTop: 6, paddingBottom: 10 },
  noGrow: { flexGrow: 0 },
  display: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: navy.glass,
    borderWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.8)',
    borderLeftColor: 'rgba(0,0,0,0.6)',
    borderRightColor: navy.glassEdge,
    borderBottomColor: navy.glassEdge,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  displayRow: { alignItems: 'center', gap: 8, paddingLeft: 12, paddingRight: 28 },
  fadeRight: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 26 },
  editDisplay: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12 },
  editTitle: { color: navy.text, fontFamily: font.display, fontSize: 16 },
  editHint: { color: navy.textMuted, fontFamily: font.body, fontSize: 12 },
  dispTitle: { color: navy.text, fontFamily: font.keyBold, fontSize: 16, maxWidth: 220 },
  segment: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  segmentGrow: { flexShrink: 1, minWidth: 0 },
  displayTall: { height: 'auto', minHeight: 46, justifyContent: 'flex-start', paddingHorizontal: 12, paddingVertical: 7, gap: 5 },
  tallRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 24 },
  tallWrap: { flexWrap: 'wrap', rowGap: 4, columnGap: 14 },
  scene: { color: navy.text, fontFamily: font.keyBold, fontSize: 14, maxWidth: 180 },
  sceneTall: { maxWidth: undefined, flexShrink: 1 },
  divider: { width: 1, height: 22, backgroundColor: navy.glassEdge, marginRight: 3 },
  time: { fontFamily: font.display, fontSize: 18, fontVariant: ['tabular-nums'], letterSpacing: 0.4 },
  caption: { color: navy.textMuted, fontFamily: font.medium, fontSize: 11.5 },
  value: { color: navy.text, fontFamily: font.keyBold, fontSize: 15, fontVariant: ['tabular-nums'] },
  led: {
    width: 9,
    height: 9,
    borderRadius: 5,
    shadowOpacity: 1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
    elevation: 3,
  },
  tabTrack: {
    marginHorizontal: space.md,
    marginBottom: space.sm,
    marginTop: 4,
    borderRadius: 15,
    backgroundColor: navy.well,
    borderWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.7)',
    borderLeftColor: 'rgba(0,0,0,0.5)',
    borderRightColor: navy.bevelLight,
    borderBottomColor: navy.bevelLight,
  },
  tabs: { gap: 6, padding: 5, alignItems: 'center' },
  tabFace: { height: 38, paddingHorizontal: 16, minWidth: 64, alignItems: 'center', justifyContent: 'center', maxWidth: 190, flexDirection: 'row', gap: 6 },
  tabsFixed: { flexDirection: 'row', gap: 4, padding: 5 },
  tabFixedWrap: { flex: 1, minWidth: 0 },
  tabFaceFixed: { height: 52, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 2 },
  tabOffFixed: { height: 55, borderRadius: 11, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 2 },
  tabFlat: { height: 38, flexDirection: 'row', gap: 6 },
  tabFlatOff: { height: 41, flexDirection: 'row', gap: 6 },
  tabTextFixed: { fontFamily: font.keyBold, fontSize: 12.5 },
  tabOff: {
    height: 41,
    paddingHorizontal: 16,
    borderRadius: 11,
    justifyContent: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 190,
  },
  tabAdd: { borderWidth: 1, borderStyle: 'dashed', borderColor: navy.outline },
  tabText: { color: navy.textMuted, fontFamily: font.keyBold, fontSize: 15 },
});
