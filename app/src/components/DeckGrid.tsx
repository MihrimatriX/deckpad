import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Animated as RNAnimated, Easing, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedRef } from 'react-native-reanimated';
import Sortable, { type SortableGridRenderItem } from 'react-native-sortables';
import { buttonIncomplete } from '../deck/actions';
import { fitGrid, GAP } from '../deck/layout';
import { useSceneThumbs, useThumbs } from '../obs/thumbs';
import type { DeckAction, DeckButton, DeckPage, DeckProfile } from '../deck/model';
import { isLocalAction, isPcAction, studioOnly } from '../deck/model';
import { buttonState, pcButtonState, runButton } from '../deck/run';
import { useWidgets, widgetButtonState } from '../deck/widgets';
import { useHub } from '../hub/client';
import { useDeck } from '../deck/store';
import { useObs } from '../obs/store';
import { useShallow } from 'zustand/react/shallow';
import { useSettings } from '../settings';
import { DeckButtonView } from './DeckButtonView';
import { Btn, Field, Sheet, toast } from './ui';
import { font, navy } from '../theme';

/** Tuşları çevreleyen ön panelin iç boşluğu. */
const FP = 12;

type PromptReq = { title: string; initial: string; resolve: (v: string | null) => void };

/**
 * `top`: tuşlar alanın üstüne yaslanır (canlı önizleme üstteyken aradaki boşluk kalmasın); yoksa ortalanır.
 */
export function DeckGrid({ page, onEditButton, top }: { page: DeckPage; onEditButton: (b: DeckButton) => void; top?: boolean }) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const editing = useDeck((s) => s.editing);
  const [promptReq, setPromptReq] = useState<PromptReq | null>(null);
  const [promptVal, setPromptVal] = useState('');
  // Önizleme yalnız dikeyde üstte durur; yatayda yanda olduğundan tuşlar ortada kalır.
  const win = useWindowDimensions();
  const alignTop = !!top && win.height > win.width;

  const askText = useCallback((title: string, initial = '') => {
    setPromptVal(initial);
    return new Promise<string | null>((resolve) => {
      setPromptReq({ title, initial, resolve });
    });
  }, []);

  const closePrompt = (value: string | null) => {
    const cur = promptReq;
    setPromptReq(null);
    cur?.resolve(value);
  };

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (Math.abs(width - box.w) > 1 || Math.abs(height - box.h) > 1) setBox({ w: width, h: height });
  };

  // Dikeyde kullanıcının ayarladığı sütun/satır kullanılır; boş kalan yükseklik tuşları uzatır.
  // Yatayda butonlar, ekrana en büyük sığacak sütun sayısıyla yeniden dizilir.
  const { size, height, cols } = useMemo(
    () => fitGrid(box.w - FP * 2 - 2, box.h - FP * 2 - 10, page.cols, page.rows, page.buttons.length),
    [box, page.cols, page.rows, page.buttons.length],
  );

  const gridWidth = size * cols + GAP * (cols - 1);
  const layoutPage = cols === page.cols ? page : { ...page, cols };

  return (
    <View style={styles.fill} onLayout={onLayout}>
      {size > 0 ? (
        editing ? (
          <EditGrid page={layoutPage} size={size} height={height} width={gridWidth} onEditButton={onEditButton} top={alignTop} />
        ) : (
          <PlayGrid page={layoutPage} size={size} height={height} width={gridWidth} top={alignTop} askText={askText} />
        )
      ) : null}
      <Sheet
        visible={!!promptReq}
        onClose={() => closePrompt(null)}
        title={promptReq?.title ?? 'Yazı'}
        footer={
          <>
            <Btn title="Vazgeç" variant="secondary" onPress={() => closePrompt(null)} />
            <Btn title="Gönder" icon="send" style={{ flex: 1 }} onPress={() => closePrompt(promptVal)} />
          </>
        }
      >
        <Field
          label="Ekranda görünecek yazı"
          value={promptVal}
          onChangeText={setPromptVal}
          placeholder="Mesajını yaz…"
          autoFocus
          multiline
        />
      </Sheet>
    </View>
  );
}

// ---------- Normal mod: basınca çalışır ----------

function PlayGrid({
  page,
  size,
  height,
  width,
  top,
  askText,
}: {
  page: DeckPage;
  size: number;
  height: number;
  width: number;
  top?: boolean;
  askText: (title: string, initial?: string) => Promise<string | null>;
}) {
  // "Yayına al" gibi yalnız stüdyo modunda işe yarayan tuşlar stüdyo modu kapalıyken gizlenir.
  const studio = useObs((s) => s.studioMode);
  const buttons = useMemo(() => (studio ? page.buttons : page.buttons.filter((b) => !studioOnly(b))), [page.buttons, studio]);
  const empty = useDeck((s) => (buttons.length ? null : emptyText(page.id, s.profile)));
  // Bu sayfadaki sahne tuşlarının küçük resimleri birkaç saniyede bir tazelenir.
  const thumbsOn = useSettings((s) => s.sceneThumbs);
  const scenes = useMemo(() => [...new Set(page.buttons.map(sceneOfButton).filter((x): x is string => !!x))], [page.buttons]);
  useSceneThumbs(scenes, thumbsOn, Math.min(320, Math.round(size * 2)));
  return (
    <ScrollView contentContainerStyle={[styles.scrollContent, top && styles.scrollTop]} showsVerticalScrollIndicator={false}>
      {empty ? (
        <View style={styles.empty}>
          <Ionicons name="apps-outline" size={36} color={navy.textMuted} />
          <Text style={styles.emptyText}>{empty}</Text>
        </View>
      ) : (
        <Faceplate>
          <View style={[styles.wrap, { width }]}>
            {buttons.map((b) => (
              <PlayButton key={b.id} button={b} size={size} height={height} askText={askText} />
            ))}
          </View>
        </Faceplate>
      )}
    </ScrollView>
  );
}

function PlayButton({
  button,
  size,
  height,
  askText,
}: {
  button: DeckButton;
  size: number;
  height: number;
  askText: (title: string, initial?: string) => Promise<string | null>;
}) {
  const obsState = useObs(useShallow((s) => buttonState(button, s)));
  const thumbsOn = useSettings((s) => s.sceneThumbs);
  const connected = useObs((s) => s.status === 'connected');
  const scene = sceneOfButton(button);
  // OBS bağlı değilken eski görüntü gösterilmez.
  const image = useThumbs((t) => (thumbsOn && connected && scene ? t.images[scene] : undefined));
  const pcState = useHub(useShallow((h) => pcButtonState(button, h)));
  const widgetState = useWidgets(useShallow((w) => widgetButtonState(button, w)));
  const state = widgetState ?? pcState ?? obsState;
  const pcConnected = useHub((s) => s.status === 'connected');
  const haptics = useSettings((s) => s.haptics);
  const setPage = useDeck((s) => s.setPage);
  const [busy, setBusy] = useState(false);
  // Basılı tutulması gereken tuşta kapak, bırakmadan çalışacağı ana kadar alttan dolar.
  const hold = useRef(new RNAnimated.Value(0)).current;
  const isSmartKey = button.actions.some((a) => a.type === 'timer' || a.type === 'counter');
  const hasLongPress = !button.confirm && (!!button.longPressActions?.length || isSmartKey);

  const checkGate = useCallback(
    (acts: DeckAction[]) => {
      const needsObs = acts.some((a) => !isLocalAction(a) && !isPcAction(a));
      const needsPc = acts.some(isPcAction);
      if (needsObs && !connected) {
        toast('OBS bağlı değil', 'error');
        return false;
      }
      if (needsPc && !pcConnected) {
        toast('Bilgisayar bağlı değil. StudioHub\'daki QR kodu okut.', 'error');
        return false;
      }
      return true;
    },
    [connected, pcConnected],
  );

  const run = useCallback(
    async (longPress = false) => {
      if (button.spacer || busy) return;
      const targetActs = longPress ? (button.longPressActions ?? []) : button.actions;
      if (targetActs.length && !checkGate(targetActs)) return;
      setBusy(true);
      try {
        const errors = await runButton(button, { goToPage: setPage, promptText: askText }, { longPress });
        if (errors.length) {
          toast(errors[0], 'error');
          if (haptics) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        } else if (longPress && isSmartKey && !button.longPressActions?.length) {
          toast('Sıfırlandı');
        }
      } catch (e: any) {
        toast(e?.message ?? 'Hata', 'error');
      } finally {
        setBusy(false);
      }
    },
    [button, busy, checkGate, haptics, setPage, askText, isSmartKey],
  );

  if (button.spacer) return <DeckButtonView button={button} size={size} height={height} state={state} />;

  return (
    <Pressable
      onPressIn={() => {
        if (haptics) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        if (button.confirm) RNAnimated.timing(hold, { toValue: 1, duration: HOLD_MS, easing: Easing.linear, useNativeDriver: false }).start();
      }}
      onPressOut={() => {
        if (!button.confirm) return;
        hold.stopAnimation();
        RNAnimated.timing(hold, { toValue: 0, duration: 180, useNativeDriver: false }).start();
      }}
      onPress={() => {
        if (button.confirm) toast('Çalıştırmak için basılı tut');
        else void run(false);
      }}
      onLongPress={() => {
        if (button.confirm) {
          if (haptics) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
          void run(false);
          return;
        }
        if (hasLongPress) {
          if (haptics) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          void run(true);
        }
      }}
      delayLongPress={button.confirm ? HOLD_MS : 500}
      accessibilityRole="button"
      accessibilityLabel={button.label}
    >
      {({ pressed }) => (
        <DeckButtonView
          button={button}
          size={size}
          height={height}
          image={image}
          state={state}
          pressed={pressed || busy}
          incomplete={buttonIncomplete(button)}
          hold={button.confirm ? hold : undefined}
        />
      )}
    </Pressable>
  );
}

// ---------- Düzenleme modu: sürükle bırak, dokununca düzenle ----------

function EditGrid({
  page,
  size,
  height,
  width,
  onEditButton,
  top,
}: {
  page: DeckPage;
  size: number;
  height: number;
  width: number;
  onEditButton: (b: DeckButton) => void;
  top?: boolean;
}) {
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const mutate = useDeck((s) => s.mutate);
  const haptics = useSettings((s) => s.haptics);

  const renderItem = useCallback<SortableGridRenderItem<DeckButton>>(
    ({ item }) => (
      <Sortable.Touchable onTap={() => onEditButton(item)} style={{ width: size, height }}>
        <DeckButtonView button={item} size={size} height={height} state={{ active: false }} editing incomplete={buttonIncomplete(item)} />
      </Sortable.Touchable>
    ),
    [size, height, onEditButton],
  );

  return (
    <Animated.ScrollView ref={scrollRef} contentContainerStyle={[styles.scrollContent, top && styles.scrollTop]} showsVerticalScrollIndicator={false}>
      <Faceplate>
      <View style={{ width }}>
        <Sortable.Grid
          key={`${page.id}-${page.cols}-${size}-${height}`}
          data={page.buttons}
          columns={page.cols}
          rowGap={GAP}
          columnGap={GAP}
          keyExtractor={(b) => b.id}
          renderItem={renderItem}
          scrollableRef={scrollRef}
          hapticsEnabled={haptics}
          dragActivationDelay={180}
          activeItemScale={1.08}
          onDragEnd={({ data }) =>
            mutate((p) => ({
              ...p,
              pages: p.pages.map((pg) => (pg.id === page.id ? { ...pg, buttons: data } : pg)),
            }))
          }
        />
      </View>
      </Faceplate>
    </Animated.ScrollView>
  );
}

/** Tuşların oturduğu ön panel: kenarları eğimli, gövdeden hafifçe yükselen bir levha. */
function Faceplate({ children }: { children: ReactNode }) {
  return (
    <LinearGradient colors={[navy.chassisTop, navy.faceplate, navy.chassisBottom]} locations={[0, 0.5, 1]} style={styles.faceplate}>
      {children}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  faceplate: {
    padding: FP,
    borderRadius: 26,
    borderWidth: 1,
    borderTopColor: navy.bevelLight,
    borderLeftColor: 'rgba(160,196,255,0.08)',
    borderRightColor: navy.bevelDark,
    borderBottomColor: navy.bevelDark,
  },
  fill: { flex: 1 },
  scrollContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  scrollTop: { justifyContent: 'flex-start' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 32 },
  emptyText: { color: navy.textMuted, fontFamily: font.medium, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
});

/** Basılı tutulacak tuşun çalışması için gereken süre. */
const HOLD_MS = 600;

/** Boş sayfada ne yapılacağını söyleyen yazı. */
function emptyText(pageId: string, profile: DeckProfile): string {
  if (pageId === profile.autoSfxPageId)
    return "OBS'teki \"Ses Efektleri\" sahnesine ses ekleyince burada tuş olarak görünür. Sahneyi OBS › Araçlar › Betikler › DeckPad'den kurabilirsin.";
  if (pageId === profile.autoScenesPageId) return "OBS'e bağlanınca sahnelerin burada tuş olarak görünür.";
  return 'Bu sayfa boş. Sağ üstteki kaleme basıp tuş ekle.';
}

/** Tuş bir sahneye geçiyorsa (yayına ya da önizlemeye) o sahnenin adı; küçük resim için. */
function sceneOfButton(b: DeckButton): string | undefined {
  if (b.spacer || b.showState === false) return undefined;
  const a = b.actions.find((x) => x.type !== 'delay');
  return a && (a.type === 'scene' || a.type === 'previewScene') && a.scene ? a.scene : undefined;
}
