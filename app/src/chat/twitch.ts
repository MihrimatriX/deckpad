import { create } from 'zustand';

// Twitch sohbetini hesap açmadan, yalnız okuma amacıyla izler: herkese açık IRC köprüsüne "justinfan" adıyla bağlanır.
// Anahtar ya da izin istemez; bu yüzden mesaj yazamaz.

export interface ChatMessage {
  id: string;
  login: string;
  name: string;
  color?: string;
  text: string;
  /** Yayıncı ve moderatör mesajları sohbette ayrı renkte işaretlenir. */
  role?: 'broadcaster' | 'mod';
}

export type ChatStatus = 'off' | 'connecting' | 'connected' | 'error';

export const useChat = create<{ status: ChatStatus; channel: string; messages: ChatMessage[] }>(() => ({
  status: 'off',
  channel: '',
  messages: [],
}));

const URL = 'wss://irc-ws.chat.twitch.tv:443';
/** Yoğun sohbette bellek ve çizim yükü sınırlı kalsın. */
const MAX_MESSAGES = 150;
/** Twitch yaklaşık 5 dakikada bir PING yollar; bu kadar sessizlik bağlantının sessizce koptuğunu gösterir. */
const SILENCE_MS = 6 * 60_000;

/** "https://twitch.tv/Kanal", "@kanal", "#kanal" → "kanal". Geçersizse boş. */
export function cleanChannel(raw: string): string {
  const s = raw.trim().replace(/^(https?:\/\/)?(www\.|m\.)?twitch\.tv\//i, '').replace(/^[@#]/, '').split(/[/?\s]/)[0].toLowerCase();
  return /^[a-z0-9_]{1,25}$/.test(s) ? s : '';
}

const ESCAPES: Record<string, string> = { s: ' ', ':': ';', '\\': '\\', r: '\r', n: '\n' };

export interface IrcLine {
  tags: Record<string, string>;
  prefix: string;
  command: string;
  params: string[];
}

/** Tek IRC satırını (IRCv3 etiketleriyle) ayrıştırır. */
export function parseIrc(line: string): IrcLine {
  let rest = line;
  const tags: Record<string, string> = {};
  const cut = () => {
    const i = rest.indexOf(' ');
    const head = i < 0 ? rest : rest.slice(0, i);
    rest = i < 0 ? '' : rest.slice(i + 1);
    return head;
  };
  if (rest.startsWith('@')) {
    for (const kv of cut().slice(1).split(';')) {
      const i = kv.indexOf('=');
      if (i > 0) tags[kv.slice(0, i)] = kv.slice(i + 1).replace(/\\(.)/g, (_, c: string) => ESCAPES[c] ?? c);
    }
  }
  const prefix = rest.startsWith(':') ? cut().slice(1) : '';
  const command = cut();
  const params: string[] = [];
  while (rest) {
    if (rest.startsWith(':')) {
      params.push(rest.slice(1));
      break;
    }
    params.push(cut());
  }
  return { tags, prefix, command, params };
}

let localId = 0;

/** PRIVMSG satırını sohbet mesajına çevirir; değilse null. */
export function toMessage(l: IrcLine): ChatMessage | null {
  if (l.command !== 'PRIVMSG' || l.params.length < 2) return null;
  const login = l.prefix.split('!')[0];
  const badges = l.tags.badges ?? '';
  // "/me" mesajları \x01ACTION …\x01 olarak gelir.
  const text = l.params[1].replace(/^\x01ACTION (.*)\x01$/, '$1');
  return {
    id: l.tags.id || `y${++localId}`,
    login,
    name: l.tags['display-name'] || login,
    color: /^#[0-9a-f]{6}$/i.test(l.tags.color ?? '') ? l.tags.color : undefined,
    text,
    role: badges.includes('broadcaster/') ? 'broadcaster' : badges.includes('moderator/') ? 'mod' : undefined,
  };
}

/** Tek kanalı izleyen istemci. Koparsa artan aralıkla yeniden bağlanır. */
export class TwitchChat {
  private ws?: WebSocket;
  private channel = '';
  private retry = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private silence?: ReturnType<typeof setTimeout>;

  constructor(private readonly socketFactory: (url: string) => WebSocket = (url) => new WebSocket(url)) {}

  start(rawChannel: string) {
    const channel = cleanChannel(rawChannel);
    const same = channel === useChat.getState().channel;
    this.stop();
    if (!channel) return;
    this.channel = channel;
    this.retry = 0;
    // Aynı kanala dönünce (sayfa değişimi) eski mesajlar ekranda kalır.
    useChat.setState({ channel, status: 'connecting', ...(same ? {} : { messages: [] }) });
    this.open();
  }

  stop() {
    this.channel = '';
    clearTimeout(this.timer);
    this.drop();
    useChat.setState({ status: 'off' });
  }

  private drop() {
    clearTimeout(this.silence);
    const ws = this.ws;
    this.ws = undefined;
    if (!ws) return;
    ws.onopen = ws.onmessage = ws.onclose = null;
    // Bağlanırken kapatılan soket hata olayı üretebilir; dinleyici boş kalırsa Node'da yakalanmamış hata olur.
    ws.onerror = () => {};
    try {
      ws.close();
    } catch {}
  }

  private watchSilence() {
    clearTimeout(this.silence);
    this.silence = setTimeout(() => this.reconnect(), SILENCE_MS);
  }

  private reconnect() {
    this.drop();
    if (!this.channel) return;
    useChat.setState({ status: 'error' });
    const delay = Math.min(30_000, 1000 * 2 ** this.retry++);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.open(), delay);
  }

  private open() {
    useChat.setState({ status: 'connecting' });
    let ws: WebSocket;
    try {
      ws = this.socketFactory(URL);
    } catch {
      this.reconnect();
      return;
    }
    this.ws = ws;
    this.watchSilence();
    ws.onopen = () => {
      ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
      ws.send(`NICK justinfan${10000 + Math.floor(Math.random() * 80000)}`);
      ws.send(`JOIN #${this.channel}`);
    };
    ws.onmessage = (ev) => {
      this.watchSilence();
      const fresh: ChatMessage[] = [];
      for (const raw of String(ev.data).split('\r\n')) {
        if (!raw) continue;
        const l = parseIrc(raw);
        if (l.command === 'PING') ws.send(`PONG :${l.params[0] ?? ''}`);
        else if (l.command === 'ROOMSTATE' || l.command === '366') {
          this.retry = 0;
          useChat.setState({ status: 'connected' });
        } else if (l.command === 'RECONNECT') {
          this.reconnect();
          return;
        } else if (l.command === 'CLEARMSG') {
          // Moderatörün sildiği mesaj telefonda da kalkar (yanlışlıkla yayına verilmesin).
          const id = l.tags['target-msg-id'];
          this.remove(fresh, (m) => m.id === id);
        } else if (l.command === 'CLEARCHAT') {
          const login = l.params[1];
          this.remove(fresh, (m) => !login || m.login === login);
        } else {
          const m = toMessage(l);
          if (m) fresh.push(m);
        }
      }
      if (fresh.length) useChat.setState((s) => ({ messages: [...s.messages, ...fresh].slice(-MAX_MESSAGES) }));
    };
    ws.onerror = () => {};
    ws.onclose = () => {
      if (this.ws === ws) this.reconnect();
    };
  }

  private remove(fresh: ChatMessage[], gone: (m: ChatMessage) => boolean) {
    for (let i = fresh.length - 1; i >= 0; i--) if (gone(fresh[i])) fresh.splice(i, 1);
    useChat.setState((s) => ({ messages: s.messages.filter((m) => !gone(m)) }));
  }
}

export const twitchChat = new TwitchChat();
