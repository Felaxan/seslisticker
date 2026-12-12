import express from 'express';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { jidNormalizedUser } from '@whiskeysockets/baileys';
import { createSoundSticker } from './converter.js';
import { unpackSticker } from './sticker-package.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const upload = multer({
  dest: path.join(tmpdir(), 'wpsticker_uploads'),
  limits: {
    fileSize: 40 * 1024 * 1024, // 40 MB
  },
});

function normalizeTargetJid(rawTarget, bot) {
  const val = String(rawTarget || '').trim();
  if (!val || val === 'self') {
    return bot.getSelfJid();
  }
  if (val.includes('@')) {
    return val;
  }
  const digits = val.replace(/\D/g, '');
  if (!digits) {
    throw new Error('Geçersiz telefon numarası veya JID');
  }
  const normalizedPhone = digits.startsWith('0') && digits.length === 11
    ? `90${digits.slice(1)}`
    : digits;
  return jidNormalizedUser(`${normalizedPhone}@s.whatsapp.net`);
}

export function createWebServer(bot, { port = 3030 } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    const host = req.get('host');
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host || '')) return res.sendStatus(403);
    if (req.method === 'POST' && req.get('origin') !== 'http://' + host) return res.sendStatus(403);
    res.set({
      'Cache-Control': 'private, no-store',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy': "frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      'X-Content-Type-Options': 'nosniff',
    });
    next();
  });
  app.use(express.json({ limit: '2mb' }));
  app.use(express.static(path.resolve(__dirname, '../public'), { maxAge: 0 }));

  app.get('/api/state', (_req, res) => {
    res.json(bot.getState());
  });

  app.post('/api/settings', (req, res) => {
    const updated = bot.updateSettings(req.body || {});
    res.json({ ok: true, settings: updated });
  });

  app.post('/api/logout', async (_req, res) => {
    try {
      await bot.logoutAndReset();
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // Web Stüdyo: Video (+ opsiyonel ses) yükle -> önizle ve/veya WhatsApp'tan gönder
  app.post(
    '/api/convert',
    upload.fields([
      { name: 'visual', maxCount: 1 },
      { name: 'audio', maxCount: 1 },
    ]),
    async (req, res) => {
      const visualFile = req.files?.visual?.[0];
      const audioFile = req.files?.audio?.[0];

      if (!visualFile) {
        if (audioFile) await fs.unlink(audioFile.path).catch(() => {});
        return res.status(400).json({ ok: false, error: 'Lütfen bir video veya görsel seçin.' });
      }

      const visExt = path.extname(visualFile.originalname || '').replace(/^\./, '') || 'mp4';
      const audExt = path.extname(audioFile?.originalname || '').replace(/^\./, '') || 'mp3';
      const renamedVisual = `${visualFile.path}.${visExt}`;
      const renamedAudio = audioFile ? `${audioFile.path}.${audExt}` : null;

      try {
        await fs.rename(visualFile.path, renamedVisual);
        if (audioFile && renamedAudio) {
          await fs.rename(audioFile.path, renamedAudio);
        }

        const startSec = Math.max(0, parseFloat(req.body?.startSec || '0') || 0);
        const rawDur = parseFloat(req.body?.durationSec || '0');
        const durationSec = rawDur > 0 ? Math.min(rawDur, 10) : null;
        const fit = req.body?.fit === 'cover' ? 'cover' : 'contain';
        const mute = req.body?.mute === 'true';
        const action = req.body?.action || 'preview'; // preview | send
        const packName = req.body?.packName || bot.settings.packName;
        const publisher = req.body?.publisher || bot.settings.publisher;
        const emoji = req.body?.emoji || '🔊';

        const fromArchive = visExt.toLowerCase() === 'stickerpop';
        if (fromArchive && (visualFile.size > 2600000 || audioFile || mute || startSec || durationSec)) {
          throw new Error('Hazır sticker için kesme, sessize alma ve harici ses seçeneklerini kapatın. Dosya en fazla 2,6 MB olabilir.');
        }
        const media = fromArchive
          ? unpackSticker(await fs.readFile(renamedVisual, 'utf8'))
          : await createSoundSticker({
          filePath: renamedVisual,
          audioPath: !mute && renamedAudio ? renamedAudio : null,
          useVideoAudio: !mute && !renamedAudio,
          fit,
          startSec,
          durationSec,
          packName,
          publisher,
          emojis: [emoji],
        });

        let sendResult = null;
        if (action === 'send') {
          const targetJid = normalizeTargetJid(req.body?.targetJid, bot);
          sendResult = await bot.sendFromStudio({
            targetJid,
            preparedMedia: media,
          });
        }

        res.json({
          ok: true,
          sent: Boolean(sendResult),
          hasAudio: media.hasAudio,
          isAnimated: media.isAnimated,
          width: media.width,
          height: media.height,
          webpBytes: media.webpBuffer.length,
          audioBytes: media.audioBuffer?.length || 0,
          audioSeconds: media.audioSeconds || 0,
          soundSha256: media.soundSha256,
          webpBase64: media.webpBuffer.toString('base64'),
          audioBase64: media.audioBuffer ? media.audioBuffer.toString('base64') : null,
        });
      } catch (err) {
        res.status(500).json({ ok: false, error: err.message });
      } finally {
        await fs.unlink(visualFile.path).catch(() => {});
        await fs.unlink(renamedVisual).catch(() => {});
        if (audioFile) await fs.unlink(audioFile.path).catch(() => {});
        if (renamedAudio) await fs.unlink(renamedAudio).catch(() => {});
      }
    }
  );

  return new Promise((resolve, reject) => {
    const server = app.listen(port, '127.0.0.1', () => {
      resolve({ app, server, url: `http://localhost:${port}` });
    });
    server.on('error', reject);
  });
}
