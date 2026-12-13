import { readFile, writeFile } from 'node:fs/promises';
import { unpackSticker } from './sticker-package.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// .env veya ortam değişkenlerinden kanal yayıncısı ayarlarını okur.
export function channelPublisherConfig(env = process.env) {
  const siteUrl = env.STICKERPOP_URL?.trim().replace(/\/+$/, '');
  const token = env.STICKERPOP_BOT_TOKEN?.trim();
  const channel = env.STICKERPOP_CHANNEL?.trim();
  if (!siteUrl || !token || !channel) return null;
  return { siteUrl, token, channel };
}

/**
 * Yönetimde "WhatsApp kanalına gönder" ile seçilen her stickerı kanala bir kez sesli olarak gönderir.
 * Takipçiler kanaldaki stickera basılı tutup iletir ya da favorilerine ekler.
 * Botun bağlı olduğu numara kanalın sahibi veya yöneticisi olmalıdır.
 */
export class ChannelPublisher {
  constructor(bot, {
    siteUrl, token, channel, stateFile,
    fetchImpl = globalThis.fetch, unpack = unpackSticker,
    intervalMs = 60_000, gapMs = 8_000, perRound = 5,
  }) {
    Object.assign(this, { bot, siteUrl, token, channel, stateFile, fetchImpl, unpack, intervalMs, gapMs, perRound });
    this.channelJid = channel.endsWith('@newsletter') ? channel : null;
    this.posted = null;
    this.running = false;
    this.timer = null;
  }

  start() {
    this.timer = setInterval(() => this.tick(), this.intervalMs);
    this.tick();
  }

  stop() {
    clearInterval(this.timer);
  }

  async request(pathname, { method = 'GET', parse = 'json' } = {}) {
    const res = await this.fetchImpl(this.siteUrl + pathname, {
      method,
      headers: { authorization: `Bearer ${this.token}`, 'x-platform': '1' },
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(`${pathname}: ${body.error || res.status}`);
    }
    return parse === 'text' ? res.text() : res.json();
  }

  async loadPosted() {
    if (this.posted) return;
    try {
      this.posted = new Set(JSON.parse(await readFile(this.stateFile, 'utf8')));
    } catch {
      this.posted = new Set();
    }
  }

  async savePosted() {
    if (this.stateFile) await writeFile(this.stateFile, JSON.stringify([...this.posted]));
  }

  async resolveChannel() {
    if (this.channelJid) return this.channelJid;
    const code = this.channel.match(/whatsapp\.com\/channel\/([A-Za-z0-9]+)/)?.[1] || this.channel;
    const info = await this.bot.sock.newsletterMetadata('invite', code);
    if (!info?.id) throw new Error('WhatsApp kanalı bulunamadı. Kanal bağlantısını kontrol edin.');
    this.channelJid = info.id;
    this.bot.addLog('info', `Sticker kanalı bulundu: ${info.thread_metadata?.name?.text || info.id}`);
    return this.channelJid;
  }

  async tick() {
    if (this.running || this.bot.status !== 'connected' || !this.bot.sock) return;
    this.running = true;
    try {
      await this.loadPosted();
      const channelJid = await this.resolveChannel();
      const queue = await this.request('/bot/queue');
      let sent = 0;
      for (const item of queue) {
        if (!this.posted.has(item.id)) {
          if (sent >= this.perRound) break;
          if (sent) await sleep(this.gapMs);
          const preparedMedia = this.unpack(await this.request(`/bot/sticker/${encodeURIComponent(item.id)}`, { parse: 'text' }));
          await this.bot.sendFromStudio({ targetJid: channelJid, preparedMedia });
          this.posted.add(item.id);
          await this.savePosted();
          sent++;
          this.bot.addLog('success', `Kanala eklendi: ${item.title || item.id}`);
        }
        // Sitedeki "Kanalda aç ve ilet" düğmesi bu işaretle açılır.
        await this.request(`/bot/posted/${encodeURIComponent(item.id)}`, { method: 'POST' });
      }
    } catch (err) {
      this.bot.addLog('error', `Kanal yayını başarısız: ${err.message}`);
    } finally {
      this.running = false;
    }
  }
}
