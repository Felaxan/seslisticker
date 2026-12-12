import * as baileys from '@whiskeysockets/baileys';
import { EventEmitter } from 'node:events';
import path from 'node:path';
import pino from 'pino';
import QRCode from 'qrcode';
import qrcodeTerminal from 'qrcode-terminal';
import { sendSoundSticker } from './sender.js';
import { installSoundStickerCodec, unwrapMessageContent } from './wire.js';

const {
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  jidNormalizedUser,
  makeWASocket,
  proto,
  useMultiFileAuthState,
} = baileys;

installSoundStickerCodec(proto);

export class WhatsAppSoundStickerBot extends EventEmitter {
  constructor({ authDir = path.resolve('auth_info') } = {}) {
    super();
    this.authDir = authDir;
    this.sock = null;
    this.status = 'disconnected'; // disconnected | qr | connecting | connected
    this.qrText = null;
    this.qrDataUrl = null;
    this.me = null;
    this.starting = null;
    this.resetting = null;
    this.retryTimer = null;
    this.savingCreds = Promise.resolve();

    this.settings = {
      autoConvertSelfChat: true, // Kendime Mesaj sohbetine atılan videoları otomatik çevir
      allowOthers: false, // Diğer kişiler de !sticker komutunu kullanabilsin mi?
      packName: 'Sesli Stickerlar',
      publisher: 'WP Sesli Sticker',
      defaultFit: 'contain',
    };

    this.botSentIds = new Set();
    this.messageStore = new Map(); // `${jid}:${id}` -> WAMessage
    this.lastVisualByChat = new Map(); // jid -> { msg, type, ext, ts }
    this.recentChats = new Map(); // jid -> { jid, name, updatedAt }
    this.activityLogs = [];

    this.logger = pino({ level: 'silent' });
  }

  addLog(level, text) {
    const entry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      time: new Date().toLocaleTimeString('tr-TR'),
      level,
      text,
    };
    this.activityLogs.unshift(entry);
    if (this.activityLogs.length > 60) {
      this.activityLogs.length = 60;
    }
    console.log(`[${entry.time}] [${level.toUpperCase()}] ${text}`);
    this.emit('state');
  }

  getState() {
    const chats = Array.from(this.recentChats.values())
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 30);
    return {
      status: this.status,
      qrDataUrl: this.qrDataUrl,
      me: this.me,
      settings: this.settings,
      recentChats: chats,
      logs: this.activityLogs.slice(0, 30),
    };
  }

  updateSettings(partial = {}) {
    if (typeof partial.autoConvertSelfChat === 'boolean') {
      this.settings.autoConvertSelfChat = partial.autoConvertSelfChat;
    }
    if (typeof partial.allowOthers === 'boolean') {
      this.settings.allowOthers = partial.allowOthers;
    }
    if (typeof partial.packName === 'string' && partial.packName.trim()) {
      this.settings.packName = partial.packName.trim().slice(0, 80);
    }
    if (typeof partial.publisher === 'string' && partial.publisher.trim()) {
      this.settings.publisher = partial.publisher.trim().slice(0, 80);
    }
    if (partial.defaultFit === 'cover' || partial.defaultFit === 'contain') {
      this.settings.defaultFit = partial.defaultFit;
    }
    this.emit('state');
    return this.settings;
  }

  rememberMessage(msg) {
    if (!msg?.key?.remoteJid || !msg?.key?.id) return;
    const keyStr = `${msg.key.remoteJid}:${msg.key.id}`;
    this.messageStore.set(keyStr, msg);
    if (this.messageStore.size > 600) {
      const oldest = this.messageStore.keys().next().value;
      this.messageStore.delete(oldest);
    }
  }

  rememberChat(jid, pushName) {
    if (!jid || jid === 'status@broadcast' || jid.endsWith('@newsletter')) return;
    const existing = this.recentChats.get(jid);
    const label =
      pushName ||
      existing?.name ||
      (jid.endsWith('@g.us') ? `Grup (${jid.slice(0, 10)}...)` : jid.split('@')[0]);
    this.recentChats.set(jid, {
      jid,
      name: label,
      updatedAt: Date.now(),
    });
  }

  isSelfChat(remoteJid) {
    if (!remoteJid || !this.me) return false;
    const normRemote = jidNormalizedUser(remoteJid);
    const normMe = this.me.jid ? jidNormalizedUser(this.me.jid) : '';
    const normLid = this.me.lid ? jidNormalizedUser(this.me.lid) : '';
    return Boolean(
      (normMe && normRemote === normMe) || (normLid && normRemote === normLid)
    );
  }

  getSelfJid() {
    if (!this.me?.jid) return null;
    return jidNormalizedUser(this.me.jid);
  }

  start() {
    if (this.sock) return;
    this.starting ??= this.connect().finally(() => { this.starting = null; });
    return this.starting;
  }

  async connect() {
    this.status = 'connecting';
    this.emit('state');

    try {
      const { state, saveCreds } = await useMultiFileAuthState(this.authDir);
      let version;
      try {
        const latest = await fetchLatestBaileysVersion();
        version = latest.version;
      } catch {
        version = undefined;
      }

      const sock = makeWASocket({
        auth: state,
        ...(version ? { version } : {}),
        logger: this.logger,
        printQRInTerminal: false,
        browser: ['WP Sesli Sticker', 'Chrome', '1.0.0'],
        syncFullHistory: false,
        markOnlineOnConnect: false,
        getMessage: async (key) => {
          const cached = this.messageStore.get(`${key.remoteJid}:${key.id}`);
          return cached?.message || undefined;
        },
      });

      this.sock = sock;
      sock.ev.on('creds.update', () => {
        if (sock !== this.sock) return;
        this.savingCreds = this.savingCreds.then(saveCreds).catch((err) => {
          this.addLog('error', `Oturum kaydedilemedi: ${err.message}`);
        });
      });

      sock.ev.on('connection.update', async (update) => {
        if (sock !== this.sock) return;
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          this.status = 'qr';
          this.qrText = qr;
          const dataUrl = await QRCode.toDataURL(qr, { margin: 2, width: 300 });
          if (sock !== this.sock || this.qrText !== qr) return;
          this.qrDataUrl = dataUrl;
          console.log('\n📱 WhatsApp QR Kodu oluşturuldu! Tarayıcıdan (http://localhost:3030) veya aşağıdan okutun:\n');
          qrcodeTerminal.generate(qr, { small: true });
          this.addLog('info', 'QR Kod hazır — WhatsApp > Bağlı Cihazlar üzerinden okutun.');
        }

        if (connection === 'open') {
          this.status = 'connected';
          this.qrText = null;
          this.qrDataUrl = null;
          const rawId = sock.user?.id || sock.authState?.creds?.me?.id || '';
          const rawLid = sock.user?.lid || sock.authState?.creds?.me?.lid || '';
          this.me = {
            jid: rawId ? jidNormalizedUser(rawId) : null,
            lid: rawLid ? jidNormalizedUser(rawLid) : null,
            name: sock.user?.name || sock.authState?.creds?.me?.name || 'WhatsApp Kullanıcısı',
          };
          if (this.me.jid) {
            this.recentChats.set(this.me.jid, {
              jid: this.me.jid,
              name: `Kendime Mesaj (${this.me.name})`,
              updatedAt: Date.now() + 1_000_000_000,
            });
          }
          this.addLog('success', `WhatsApp bağlandı: ${this.me.name} (${this.me.jid})`);
        }

        if (connection === 'close') {
          const statusCode =
            lastDisconnect?.error?.output?.statusCode ?? lastDisconnect?.error?.statusCode;
          const loggedOut = statusCode === DisconnectReason.loggedOut;
          this.sock = null;
          this.me = null;
          this.status = 'disconnected';
          this.qrText = null;
          this.qrDataUrl = null;
          this.emit('state');

          if (loggedOut) {
            this.addLog('warn', 'WhatsApp oturumu kapandı. Tekrar giriş için yeni QR kod hazırlanıyor.');
            await this.logoutAndReset().catch((err) => this.addLog('error', `Yeni oturum başlatılamadı: ${err.message}`));
          } else {
            this.addLog('warn', `Bağlantı koptu (kod=${statusCode || 'bilinmiyor'}), 3 sn içinde yeniden bağlanılıyor...`);
            this.retryTimer = setTimeout(() => {
              this.start().catch((err) => this.addLog('error', `Yeniden bağlanma hatası: ${err.message}`));
            }, 3000);
          }
        }
      });

      sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (sock !== this.sock) return;
        if (type !== 'notify' && type !== 'append') return;
        for (const msg of messages) {
          try {
            await this.handleIncomingMessage(msg);
          } catch (err) {
            this.addLog('error', `Mesaj işleme hatası: ${err.message}`);
          }
        }
      });
    } catch (err) {
      this.status = 'disconnected';
      this.emit('state');
      throw err;
    }
  }

  logoutAndReset() {
    this.resetting ??= this.resetSession().finally(() => { this.resetting = null; });
    return this.resetting;
  }

  async resetSession() {
    clearTimeout(this.retryTimer);
    if (this.starting) await this.starting.catch(() => {});
    const sock = this.sock;
    this.sock = null;
    try {
      if (sock) {
        await sock.logout().catch(() => {});
        sock.end?.();
      }
    } catch {}
    await this.savingCreds;
    const fs = await import('node:fs/promises');
    await fs.rm(this.authDir, { recursive: true, force: true });
    this.me = null;
    this.qrText = null;
    this.recentChats.clear();
    this.messageStore.clear();
    this.lastVisualByChat.clear();
    this.botSentIds.clear();
    this.status = 'disconnected';
    this.qrDataUrl = null;
    this.addLog('info', 'Oturum sıfırlandı, yeni QR kod oluşturuluyor...');
    await this.start();
  }

  parseCommand(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;

    // Desteklenen komutlar: !sticker, .sticker, !s, .s, !ss, .ss, !sesli
    const match = raw.match(/^[.!\/](sticker|s|ss|sesli)(?:\s+(.*))?$/i);
    if (!match) return null;

    const argsStr = (match[2] || '').trim();
    const tokens = argsStr ? argsStr.split(/\s+/) : [];

    let fit = this.settings.defaultFit;
    let mute = false;
    const numbers = [];

    for (const tok of tokens) {
      const lower = tok.toLowerCase();
      if (['kare', 'doldur', 'crop', 'cover'].includes(lower)) {
        fit = 'cover';
      } else if (['sigdir', 'sığdır', 'contain', 'tam'].includes(lower)) {
        fit = 'contain';
      } else if (['sessiz', 'mute', 'nosound'].includes(lower)) {
        mute = true;
      } else if (/^\d+(?:[.,]\d+)?$/.test(lower)) {
        numbers.push(parseFloat(lower.replace(',', '.')));
      }
    }

    const startSec = numbers.length >= 1 ? numbers[0] : 0;
    const durationSec = numbers.length >= 2 ? numbers[1] : null;

    return { fit, mute, startSec, durationSec };
  }

  extractMediaDetails(rawMessage) {
    const content = unwrapMessageContent(rawMessage);
    if (!content) return null;

    if (content.videoMessage) {
      return {
        kind: 'video',
        mediaMsg: content.videoMessage,
        caption: content.videoMessage.caption || '',
        ext: 'mp4',
        gifPlayback: Boolean(content.videoMessage.gifPlayback),
        contextInfo: content.videoMessage.contextInfo || null,
      };
    }
    if (content.imageMessage) {
      return {
        kind: 'image',
        mediaMsg: content.imageMessage,
        caption: content.imageMessage.caption || '',
        ext: 'jpg',
        contextInfo: content.imageMessage.contextInfo || null,
      };
    }
    if (content.audioMessage) {
      return {
        kind: 'audio',
        mediaMsg: content.audioMessage,
        caption: '',
        ext: 'ogg',
        contextInfo: content.audioMessage.contextInfo || null,
      };
    }
    if (content.documentMessage) {
      const mime = content.documentMessage.mimetype || '';
      if (mime.startsWith('video/')) {
        return {
          kind: 'video',
          mediaMsg: content.documentMessage,
          caption: content.documentMessage.caption || '',
          ext: mime.split('/')[1]?.split(';')[0] || 'mp4',
          contextInfo: content.documentMessage.contextInfo || null,
        };
      }
    }
    return null;
  }

  async react(jid, key, emoji) {
    if (!this.sock) return;
    try {
      await this.sock.sendMessage(jid, { react: { text: emoji, key } });
    } catch {}
  }

  async handleIncomingMessage(msg) {
    if (!msg?.message || !msg?.key?.remoteJid) return;
    const remoteJid = msg.key.remoteJid;
    if (remoteJid === 'status@broadcast') return;
    if (this.botSentIds.has(msg.key.id)) return;

    this.rememberMessage(msg);
    if (!msg.key.fromMe && msg.pushName) {
      this.rememberChat(remoteJid, msg.pushName);
    } else {
      this.rememberChat(remoteJid);
    }

    const content = unwrapMessageContent(msg.message);
    if (!content) return;

    // Son görseli/videoyu sohbet bazında hatırla (ses dosyasıyla birleştirmek için kullanışlı)
    const directMedia = this.extractMediaDetails(content);
    if (directMedia && (directMedia.kind === 'video' || directMedia.kind === 'image')) {
      this.lastVisualByChat.set(remoteJid, {
        msg,
        kind: directMedia.kind,
        ext: directMedia.ext,
        ts: Date.now(),
      });
    }

    // Yetki kontrolü
    if (!msg.key.fromMe && !this.settings.allowOthers) {
      return;
    }

    const text =
      content.conversation ||
      content.extendedTextMessage?.text ||
      directMedia?.caption ||
      '';

    const cmd = this.parseCommand(text);
    const isSelf = this.isSelfChat(remoteJid);

    // Durum 1: Kendi sohbetine ("Kendime Mesaj") komutsuz video atıldıysa ve otomatik mod açıksa
    if (!cmd && isSelf && msg.key.fromMe && this.settings.autoConvertSelfChat && directMedia?.kind === 'video') {
      await this.convertAndSendFromChat({
        chatJid: remoteJid,
        triggerMsg: msg,
        visualMsg: msg,
        visualExt: directMedia.ext,
        audioMsg: null,
        options: {
          fit: this.settings.defaultFit,
          mute: false,
          startSec: 0,
          durationSec: null,
        },
      });
      return;
    }

    if (!cmd) return;

    // Durum 2: Video/Görsel kendi açıklamasında (caption) komutla gönderildiyse
    if (directMedia && (directMedia.kind === 'video' || directMedia.kind === 'image')) {
      await this.convertAndSendFromChat({
        chatJid: remoteJid,
        triggerMsg: msg,
        visualMsg: msg,
        visualExt: directMedia.ext,
        audioMsg: null,
        options: cmd,
      });
      return;
    }

    // Durum 3: Alıntılanan (yanıtlanan) bir mesaj varsa
    const ctxInfo =
      content.extendedTextMessage?.contextInfo ||
      directMedia?.contextInfo ||
      null;

    if (ctxInfo?.quotedMessage) {
      const quotedUnwrapped = unwrapMessageContent(ctxInfo.quotedMessage);
      const quotedMedia = this.extractMediaDetails(quotedUnwrapped);

      const syntheticQuotedWAMessage = {
        key: {
          remoteJid,
          id: ctxInfo.stanzaId || `quoted_${Date.now()}`,
          fromMe: false,
          ...(ctxInfo.participant ? { participant: ctxInfo.participant } : {}),
        },
        message: quotedUnwrapped,
      };

      if (quotedMedia && (quotedMedia.kind === 'video' || quotedMedia.kind === 'image')) {
        // Eğer kullanıcı ses dosyası gönderirken bir videoya/resme yanıt verdiyse (veya sadece metinle yanıt verdiyse)
        const extraAudioMsg = directMedia?.kind === 'audio' ? msg : null;
        await this.convertAndSendFromChat({
          chatJid: remoteJid,
          triggerMsg: msg,
          visualMsg: syntheticQuotedWAMessage,
          visualExt: quotedMedia.ext,
          audioMsg: extraAudioMsg,
          options: cmd,
        });
        return;
      }

      // Kullanıcı bir sesli mesaja/ses dosyasına !sticker diye yanıt verdiyse, sohbetteki son görsel/videoyla birleştir!
      if (quotedMedia && quotedMedia.kind === 'audio') {
        const lastVis = this.lastVisualByChat.get(remoteJid);
        if (lastVis && Date.now() - lastVis.ts < 30 * 60 * 1000) {
          await this.convertAndSendFromChat({
            chatJid: remoteJid,
            triggerMsg: msg,
            visualMsg: lastVis.msg,
            visualExt: lastVis.ext,
            audioMsg: syntheticQuotedWAMessage,
            options: cmd,
          });
          return;
        }
      }
    }

    // Yardım mesajı (eğer medya bulunamadıysa)
    const helpReply = await this.sock.sendMessage(
      remoteJid,
      {
        text:
          '🔊 *WP Sesli Sticker Kullanımı:*\n\n' +
          '1️⃣ Sohbetteki herhangi bir *videoyu yanıtlayıp* `.s` veya `!sticker` yazın.\n' +
          '2️⃣ Tam kare kırpmak için: `.s kare`\n' +
          '3️⃣ Belirli aralığı kesmek için (örn. 2. sn\'den 5 sn): `.s 2 5`\n' +
          '4️⃣ Bir resme/videoya özel ses eklemek için önce resmi atın, sonra sesli mesajı yanıtlayıp `.s` yazın!',
      },
      { quoted: msg }
    );
    if (helpReply?.key?.id) this.botSentIds.add(helpReply.key.id);
  }

  async convertAndSendFromChat({
    chatJid,
    triggerMsg,
    visualMsg,
    visualExt = 'mp4',
    audioMsg = null,
    options,
  }) {
    await this.react(chatJid, triggerMsg.key, '⏳');
    this.addLog('info', `Video/medya indiriliyor ve sesli stickera çevriliyor (${chatJid})...`);

    try {
      const visualBuffer = await downloadMediaMessage(
        visualMsg,
        'buffer',
        {},
        {
          logger: this.logger,
          reuploadRequest: this.sock.updateMediaMessage,
        }
      );

      let customAudioBuffer = null;
      if (audioMsg && !options.mute) {
        customAudioBuffer = await downloadMediaMessage(
          audioMsg,
          'buffer',
          {},
          {
            logger: this.logger,
            reuploadRequest: this.sock.updateMediaMessage,
          }
        );
      }

      const result = await sendSoundSticker(this.sock, chatJid, {
        fileBuffer: visualBuffer,
        fileExt: visualExt,
        audioBuffer: customAudioBuffer,
        audioExt: 'ogg',
        useVideoAudio: !options.mute && !customAudioBuffer,
        fit: options.fit || this.settings.defaultFit,
        startSec: options.startSec || 0,
        durationSec: options.durationSec,
        packName: this.settings.packName,
        publisher: this.settings.publisher,
        quoted: triggerMsg,
      });

      this.botSentIds.add(result.messageId);
      await this.react(chatJid, triggerMsg.key, result.hasAudio ? '🔊' : '✅');

      const kbWebp = (result.webpBytes / 1024).toFixed(1);
      const kbAud = (result.audioBytes / 1024).toFixed(1);
      this.addLog(
        'success',
        result.hasAudio
          ? `Sesli Sticker gönderildi! (WebP: ${kbWebp} KB, Ses: ${kbAud} KB / ${result.audioSeconds} sn)`
          : `Hareketli Sticker gönderildi (videoda ses kanalı yoktu veya sessiz seçildi - ${kbWebp} KB)`
      );
      return result;
    } catch (err) {
      await this.react(chatJid, triggerMsg.key, '❌');
      this.addLog('error', `Dönüştürme başarısız: ${err.message}`);
      const errReply = await this.sock
        .sendMessage(
          chatJid,
          { text: `❌ Sticker oluşturulamadı: ${err.message}` },
          { quoted: triggerMsg }
        )
        .catch(() => null);
      if (errReply?.key?.id) this.botSentIds.add(errReply.key.id);
      throw err;
    }
  }

  async sendFromStudio({ targetJid, preparedMedia }) {
    if (this.status !== 'connected' || !this.sock) {
      throw new Error('WhatsApp henüz bağlı değil. Lütfen önce QR kodu okutun.');
    }
    const jid = targetJid === 'self' || !targetJid ? this.getSelfJid() : targetJid;
    if (!jid) {
      throw new Error('Hedef sohbet bulunamadı');
    }

    const result = await sendSoundSticker(this.sock, jid, { preparedMedia });
    this.botSentIds.add(result.messageId);
    this.addLog(
      'success',
      `Web Stüdyo'dan ${jid} sohbetine ${result.hasAudio ? 'Sesli Sticker' : 'Sticker'} gönderildi!`
    );
    return result;
  }
}
