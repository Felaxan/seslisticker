import assert from 'node:assert/strict';
import { execFile as execFileCb } from 'node:child_process';
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { proto } from '@whiskeysockets/baileys';
import { createSoundSticker } from '../src/converter.js';
import { extractWhatsAppExifMeta, parseWebpInfo } from '../src/webp.js';
import {
  installSoundStickerCodec,
  registerPendingSoundSticker,
  scanWireFields,
} from '../src/wire.js';

const execFile = promisify(execFileCb);

test('MP4 videoyu sesli stickera (512x512 WebP + EXIF 0x5741 + Ogg/Opus) çevirir', async () => {
  const sampleMp4 = path.join(tmpdir(), `wpss_test_${Date.now()}.mp4`);
  try {
    // 1.5 saniyelik test videosu + 440Hz ses üret
    await execFile('ffmpeg', [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc=duration=1.5:size=320x240:rate=12',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:duration=1.5',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-shortest',
      sampleMp4,
    ]);

    const res = await createSoundSticker({
      filePath: sampleMp4,
      useVideoAudio: true,
      packName: 'Test Paket',
      publisher: 'Test Yapımcı',
      fit: 'contain',
    });

    assert.equal(res.hasAudio, true);
    assert.equal(res.isAnimated, true);
    assert.equal(res.width, 512);
    assert.equal(res.height, 512);
    assert.ok(res.webpBuffer.length > 100 && res.webpBuffer.length <= 950_000);
    assert.ok(res.audioBuffer && res.audioBuffer.length > 50);
    assert.equal(res.audioBuffer.toString('ascii', 0, 4), 'OggS');

    const expectedSha = createHash('sha256').update(res.audioBuffer).digest('base64');
    assert.equal(res.soundSha256, expectedSha);

    const parsed = parseWebpInfo(res.webpBuffer);
    assert.equal(parsed.isAnimated, true);
    assert.equal(parsed.hasExif, true);

    const exif = extractWhatsAppExifMeta(res.webpBuffer);
    assert.equal(exif['sticker-pack-name'], 'Test Paket');
    assert.equal(exif['sound-sha256'], expectedSha);
  } finally {
    await fs.unlink(sampleMp4).catch(() => {});
  }
});

test('Baileys 7.2.0 proto.Message üzerinde field 134 (audioStickerMessage) encode/decode çalışır', () => {
  installSoundStickerCodec(proto);

  const audioMsg = proto.Message.AudioMessage.create({
    url: 'https://mmg.whatsapp.net/d/f/test.enc',
    mimetype: 'audio/ogg; codecs=opus',
    seconds: 3,
    ptt: false,
  });
  const audioBytes = proto.Message.AudioMessage.encode(audioMsg).finish();

  const stickerMsg = proto.Message.StickerMessage.create({
    url: 'https://mmg.whatsapp.net/d/f/sticker.enc',
    mimetype: 'image/webp',
    width: 512,
    height: 512,
    isAnimated: true,
    fileEncSha256: Buffer.alloc(32, 7),
  });

  registerPendingSoundSticker(stickerMsg, {
    audioBytes,
    premium: 0,
    emojis: '🔊',
  });

  const wireBytes = proto.Message.encode({ stickerMessage: stickerMsg }).finish();
  const topFields = scanWireFields(wireBytes);
  assert.ok(
    topFields.some((f) => f.fieldNum === 134 && f.wireType === 2),
    'Wire çıktısında protobuf field 134 bulunmalı'
  );
  assert.ok(
    !topFields.some((f) => f.fieldNum === 26),
    'Üst seviyede düz field 26 kalmamalı, 134 içine sarılmalı'
  );

  const decoded = proto.Message.decode(wireBytes);
  const innerSticker = decoded.audioStickerMessage?.message?.stickerMessage;
  assert.ok(innerSticker, 'audioStickerMessage.message.stickerMessage çözümlenmeli');
  assert.equal(innerSticker.emojis, '🔊');
  assert.equal(innerSticker.audioMessage?.mimetype, 'audio/ogg; codecs=opus');
  assert.equal(innerSticker.audioMessage?.seconds, 3);
});
