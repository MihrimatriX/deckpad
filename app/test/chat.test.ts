// Twitch sohbet istemcisi: gerçek IRC satır biçimleriyle, sahte soket üzerinden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanChannel, parseIrc, toMessage, TwitchChat, useChat } from '../src/chat/twitch';

const line = (id: string, login: string, text: string, tags = '') =>
  `@badges=;color=#1E90FF;display-name=${login.toUpperCase()};id=${id}${tags} :${login}!${login}@${login}.tmi.twitch.tv PRIVMSG #kanal :${text}`;

class FakeSocket {
  sent: string[] = [];
  closed = false;
  onopen: any;
  onmessage: any;
  onclose: any;
  onerror: any;
  send(s: string) {
    this.sent.push(s);
  }
  close() {
    this.closed = true;
  }
  recv(...lines: string[]) {
    this.onmessage({ data: lines.map((l) => l + '\r\n').join('') });
  }
}

test('kanal adı bağlantıdan ve @/# ile yazımdan çıkarılır', () => {
  for (const s of ['Kanal_1', ' @kanal_1 ', '#kanal_1', 'https://www.twitch.tv/Kanal_1', 'twitch.tv/kanal_1/videos?x=1']) assert.equal(cleanChannel(s), 'kanal_1');
  for (const s of ['', 'kanal adı!', 'x'.repeat(26), 'a\r\nJOIN']) assert.ok(!/[\r\n]/.test(cleanChannel(s)));
  assert.equal(cleanChannel('çok-kötü'), '');
});

test('IRC satırı: etiket kaçışları, iki noktalı metin, /me ve rozetler', () => {
  const l = parseIrc('@display-name=A\\sB;badges=moderator/1 :ab!ab@x PRIVMSG #k :selam: nasıl :)');
  assert.equal(l.tags['display-name'], 'A B');
  const m = toMessage(l)!;
  assert.equal(m.text, 'selam: nasıl :)');
  assert.equal(m.role, 'mod');
  assert.equal(toMessage(parseIrc(':a!a@x PRIVMSG #k :\x01ACTION dans eder\x01'))!.text, 'dans eder');
  assert.equal(toMessage(parseIrc('PING :tmi.twitch.tv')), null);
});

test('katılır, PING yanıtlar, mesajları toplar, silinenleri kaldırır, durunca soketi kapatır', () => {
  const socks: FakeSocket[] = [];
  const chat = new TwitchChat(() => {
    const s = new FakeSocket();
    socks.push(s);
    return s as any;
  });
  try {
    chat.start('@Kanal');
    const s = socks[0];
    s.onopen();
    assert.ok(s.sent.includes('JOIN #kanal'));
    assert.ok(s.sent.some((x) => /^NICK justinfan\d+$/.test(x)));
    s.recv('@room-id=1 :tmi.twitch.tv ROOMSTATE #kanal');
    assert.equal(useChat.getState().status, 'connected');
    s.recv('PING :tmi.twitch.tv');
    assert.equal(s.sent.at(-1), 'PONG :tmi.twitch.tv');

    s.recv(line('1', 'ali', 'selam'), line('2', 'veli', 'spam'), line('3', 'veli', 'spam 2'), line('4', 'ayse', 'kötü söz'));
    assert.deepEqual(useChat.getState().messages.map((m) => m.name), ['ALI', 'VELI', 'VELI', 'AYSE']);
    s.recv('@target-msg-id=4 :tmi.twitch.tv CLEARMSG #kanal :kötü söz');
    s.recv(':tmi.twitch.tv CLEARCHAT #kanal :veli');
    assert.deepEqual(useChat.getState().messages.map((m) => m.id), ['1']);

    s.recv(...Array.from({ length: 200 }, (_, i) => line(`n${i}`, 'ali', `m${i}`)));
    assert.equal(useChat.getState().messages.length, 150, 'liste sınırlı kalır');
    assert.equal(useChat.getState().messages.at(-1)!.text, 'm199');

    chat.stop();
    assert.equal(s.closed, true);
    chat.start('kanal');
    assert.equal(useChat.getState().messages.length, 150, 'aynı kanala dönünce mesajlar kalır');
    chat.start('baska');
    assert.equal(useChat.getState().messages.length, 0);
  } finally {
    chat.stop();
  }
});

test('koparsa kendiliğinden yeniden bağlanır', async () => {
  const socks: FakeSocket[] = [];
  const chat = new TwitchChat(() => {
    socks.push(new FakeSocket());
    return socks.at(-1) as any;
  });
  try {
    chat.start('kanal');
    socks[0].onclose();
    assert.equal(useChat.getState().status, 'error');
    await new Promise((r) => setTimeout(r, 1100));
    assert.equal(socks.length, 2);
    assert.equal(useChat.getState().status, 'connecting');
  } finally {
    chat.stop();
  }
});
