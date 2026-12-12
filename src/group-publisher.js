import { readFile, writeFile } from 'node:fs/promises';
import { unpackSticker } from './sticker-package.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// .env veya ortam değişkenlerinden grup yayıncısı ayarlarını okur.
export function groupPublisherConfig(env = process.env) {
  const siteUrl = env.STICKERPOP_URL?.trim().replace(/\/+$/, '');
  const token = env.STICKERPOP_BOT_TOKEN?.trim();
  const group = env.STICKERPOP_GROUP?.trim();
  if (!siteUrl || !token || !group) return null;
  return { siteUrl, token, group };
}

/**
 * Sitede yayına giren her stickerı WhatsApp grubuna bir kez sesli olarak gönderir.
 * Kullanıcılar gruptaki stickera dokunup "Favorilere ekle" ile kendi çıkartmalarına alır.
 */
export class GroupPublisher {
  constructor(bot, {
    siteUrl, token, group, stateFile,
    fetchImpl = globalThis.fetch, unpack = unpackSticker,
    intervalMs = 60_000, gapMs = 8_000, perRound = 5,
  }) {
    Object.assign(this, { bot, siteUrl, token, group, stateFile, fetchImpl, unpack, intervalMs, gapMs, perRound });
    this.groupJid = group.endsWith('@g.us') ? group : null;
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

  async resolveGroup() {
    if (this.groupJid) return this.groupJid;
    const code = this.group.match(/chat\.whatsapp\.com\/([A-Za-z0-9]+)/)?.[1] || this.group;
    const info = await this.bot.sock.groupGetInviteInfo(code);
    this.groupJid = info.id;
    this.bot.addLog('info', `Sticker grubu bulundu: ${info.subject || info.id}`);
    return this.groupJid;
  }

  async tick() {
    if (this.running || this.bot.status !== 'connected' || !this.bot.sock) return;
    this.running = true;
    try {
      await this.loadPosted();
      const groupJid = await this.resolveGroup();
      const queue = await this.request('/bot/queue');
      let sent = 0;
      for (const item of queue) {
        if (!this.posted.has(item.id)) {
          if (sent >= this.perRound) break;
          if (sent) await sleep(this.gapMs);
          const preparedMedia = this.unpack(await this.request(`/bot/sticker/${encodeURIComponent(item.id)}`, { parse: 'text' }));
          await this.bot.sendFromStudio({ targetJid: groupJid, preparedMedia });
          this.posted.add(item.id);
          await this.savePosted();
          sent++;
          this.bot.addLog('success', `Gruba eklendi: ${item.title || item.id}`);
        }
        // Sitedeki "WhatsApp'ta al" düğmesi bu işaretle açılır.
        await this.request(`/bot/posted/${encodeURIComponent(item.id)}`, { method: 'POST' });
      }
    } catch (err) {
      this.bot.addLog('error', `Grup yayını başarısız: ${err.message}`);
    } finally {
      this.running = false;
    }
  }
}
