// Yayın sağlığı: durum ekranında yalnız bir sorun olduğunda gösterilecek kısa uyarılar. React'tan bağımsız.
import type { ObsState } from './store';

/** Bu CPU yüzdesinin üstü uyarı sayılır. */
export const CPU_WARN = 85;
/** Atlanan karelerin toplam kareye oranı bunu geçerse uyarı verilir (%0,5). */
export const SKIP_WARN = 0.005;

/**
 * OBS ölçümlerinden kullanıcıya gösterilecek uyarılar; her şey yolundaysa boş dizi.
 * Sayılar yerine ne olduğunu söyler: "CPU %92", "Kodlayıcı yetişmiyor", "Ağ: 12 kare düştü".
 */
export function healthWarnings(s: Pick<ObsState, 'stats' | 'stream'>): string[] {
  const out: string[] = [];
  const st = s.stats;
  if (st) {
    if (st.cpu >= CPU_WARN) out.push(`CPU %${Math.round(st.cpu)}`);
    if (st.renderTotal > 0 && st.renderSkipped / st.renderTotal > SKIP_WARN) out.push('Görüntü kare atlıyor');
    if (st.outputTotal > 0 && st.outputSkipped / st.outputTotal > SKIP_WARN) out.push('Kodlayıcı yetişmiyor');
  }
  if (s.stream.active && (s.stream.dropped ?? 0) > 0) out.push(`Ağ: ${s.stream.dropped} kare düştü`);
  return out;
}
