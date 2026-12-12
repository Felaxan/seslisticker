import { createHash } from 'node:crypto';
import { parseWebpInfo } from './webp.js';
import { MAX_SOUND_STICKER_WEBP_BYTES, MAX_STICKER_AUDIO_BYTES } from './converter.js';

// Portable archive format for the local studio. WhatsApp receives preparedMedia.
export function packSticker(media) {
  return JSON.stringify({
    format: 'stickerpop/1',
    webp: media.webpBuffer.toString('base64'),
    opus: media.audioBuffer?.toString('base64') ?? null,
    seconds: media.audioSeconds,
  });
}

export function unpackSticker(text) {
  const pack = JSON.parse(text);
  if (pack?.format !== 'stickerpop/1' || typeof pack.webp !== 'string' ||
      (pack.opus !== null && typeof pack.opus !== 'string')) {
    throw new Error('Geçersiz Stickerpop dosyası.');
  }
  const webpBuffer = Buffer.from(pack.webp, 'base64');
  const audioBuffer = pack.opus ? Buffer.from(pack.opus, 'base64') : null;
  const info = parseWebpInfo(webpBuffer);
  const soundSha256 = audioBuffer && createHash('sha256').update(audioBuffer).digest('base64');
  if (!info.hasExif || webpBuffer.length > MAX_SOUND_STICKER_WEBP_BYTES ||
      info.width !== info.height || info.width > 512 || !info.width ||
      (info.exifMeta?.['sound-sha256'] ?? null) !== soundSha256 ||
      (audioBuffer && (audioBuffer.length > MAX_STICKER_AUDIO_BYTES ||
        audioBuffer.toString('ascii', 0, 4) !== 'OggS' ||
        !audioBuffer.subarray(0, 64).includes('OpusHead') ||
        !Number.isInteger(pack.seconds) || pack.seconds < 1 || pack.seconds > 10))) {
    throw new Error('Sticker görüntüsü veya sesi doğrulanamadı.');
  }
  return {
    ...info, webpBuffer, audioBuffer, soundSha256,
    hasAudio: !!audioBuffer,
    audioSeconds: audioBuffer ? pack.seconds : null,
    audioMimetype: audioBuffer ? 'audio/ogg; codecs=opus' : null,
    emojis: [audioBuffer ? '🔊' : '✨'],
  };
}
