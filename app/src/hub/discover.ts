// Yerel ağda StudioHub keşfi: bilgisayarın IP adresi değiştiğinde QR yeniden okutmadan bulur.
// Ek yerel modül (UDP) istemez; Expo Go, Android APK ve web'de aynı şekilde çalışır.

export interface DiscoveredHub {
  host: string;
  name: string;
  hubPort: number;
  obsPort: number;
  id: string;
  version?: string;
}

/**
 * StudioHub'daki HubHost.TokenFingerprint ile bire bir aynı 12 haneli SHA-256 özeti.
 * Saf JS uygulaması: Hermes, Node ve tarayıcıda bağımlılıksız çalışır.
 */
export function tokenFingerprint(token: string): string {
  return sha256Hex('studiohub-id:' + token).slice(0, 12);
}

/**
 * Tek bir IP adresinde StudioHub /discover ucunu dener.
 */
export async function probeHub(host: string, port = 4466, timeoutMs = 650): Promise<DiscoveredHub | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(`http://${host}:${port}/discover`, { signal: ctl.signal });
    if (!r.ok) return null;
    const d: any = await r.json();
    if (d?.app !== 'studiohub' || typeof d.id !== 'string') return null;
    return {
      host,
      name: String(d.name || host),
      hubPort: Number(d.hubPort) || port,
      obsPort: Number(d.obsPort) || 4455,
      id: d.id,
      version: typeof d.version === 'string' ? d.version : undefined,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Verilen alt ağdaki (/24) ya da özel adres listesindeki StudioHub örneklerini paralel tarar.
 * `token` verilirse eşleşen kendi bilgisayarını bulduğu anda taramayı durdurur.
 */
export async function discoverHubs(opts: {
  lastHost?: string;
  port?: number;
  token?: string;
  hosts?: string[];
  timeoutMs?: number;
  concurrency?: number;
} = {}): Promise<DiscoveredHub[]> {
  const port = opts.port ?? 4466;
  const wantedId = opts.token ? tokenFingerprint(opts.token) : undefined;
  const timeoutMs = opts.timeoutMs ?? 600;
  const concurrency = opts.concurrency ?? 24;

  const targets = opts.hosts ? [...opts.hosts] : buildCandidates(opts.lastHost);
  const found: DiscoveredHub[] = [];
  let idx = 0;
  let stop = false;

  const worker = async () => {
    while (!stop && idx < targets.length) {
      const host = targets[idx++];
      const hit = await probeHub(host, port, timeoutMs);
      if (!hit) continue;
      found.push(hit);
      if (wantedId && hit.id === wantedId) {
        stop = true;
        return;
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, () => worker()));
  return wantedId ? found.filter((h) => h.id === wantedId) : found;
}

/** Son bilinen IP'nin /24 alt ağını (yoksa yaygın 192.168.1.x ve 192.168.0.x'i) üretir. */
export function buildCandidates(lastHost?: string): string[] {
  const m = lastHost?.trim().match(/^(\d{1,3}\.\d{1,3}\.\d{1,3})\.(\d{1,3})$/);
  const prefixes = m ? [m[1]] : ['192.168.1', '192.168.0'];
  const out: string[] = [];
  for (const pre of prefixes) {
    for (let i = 1; i <= 254; i++) out.push(`${pre}.${i}`);
  }
  return out;
}

// ---------- Saf JS SHA-256 (FIPS 180-4) ----------

const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function utf8Bytes(str: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c < 0x80) bytes.push(c);
    else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(++i);
      c = 0x10000 + (((c - 0xd800) << 10) | (next - 0xdc00));
      bytes.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 0x3f), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    } else bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
  }
  return bytes;
}

function sha256Hex(input: string): string {
  const msg = utf8Bytes(input);
  const bitLen = msg.length * 8;
  msg.push(0x80);
  while (msg.length % 64 !== 56) msg.push(0);
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  msg.push((hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff);
  msg.push((lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Int32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let i = 0; i < msg.length; i += 64) {
    for (let t = 0; t < 16; t++) {
      w[t] = (msg[i + t * 4] << 24) | (msg[i + t * 4 + 1] << 16) | (msg[i + t * 4 + 2] << 8) | msg[i + t * 4 + 3];
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[t] + w[t]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + temp1) | 0;
      d = c; c = b; b = a; a = (temp1 + temp2) | 0;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
}
