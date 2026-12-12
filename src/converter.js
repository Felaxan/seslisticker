import { createHash, randomBytes } from 'node:crypto';
import { execFile as execFileCb } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  STICKER_SIDE_PX,
  buildStickerMetadata,
  injectWhatsAppExif,
  parseWebpInfo,
} from './webp.js';

const execFile = promisify(execFileCb);

export const MAX_SOUND_STICKER_WEBP_BYTES = 950_000;
export const MAX_PLAIN_ANIMATED_WEBP_BYTES = 490_000;
export const MAX_PLAIN_STATIC_WEBP_BYTES = 98_000;
export const MAX_STICKER_AUDIO_BYTES = 950_000;
export const DEFAULT_MAX_DURATION_SEC = 10;

const STATIC_IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'bmp']);

async function safeUnlink(filePath) {
  if (!filePath) return;
  try {
    await fs.unlink(filePath);
  } catch {}
}

export async function probeMediaInfo(filePath, ffprobeBin = process.env.FFPROBE_BIN || 'ffprobe') {
  try {
    const { stdout } = await execFile(
      ffprobeBin,
      [
        '-v',
        'error',
        '-print_format',
        'json',
        '-show_format',
        '-show_streams',
        filePath,
      ],
      { timeout: 15_000, maxBuffer: 4 * 1024 * 1024 }
    );
    const data = JSON.parse(stdout);
    const streams = Array.isArray(data.streams) ? data.streams : [];
    const videoStream = streams.find((s) => s.codec_type === 'video');
    const audioStream = streams.find((s) => s.codec_type === 'audio');
    const duration = parseFloat(data.format?.duration || videoStream?.duration || audioStream?.duration || '0');
    const nbFrames = parseInt(videoStream?.nb_frames || '0', 10);
    return {
      durationSec: Number.isFinite(duration) && duration > 0 ? duration : 0,
      hasVideo: Boolean(videoStream),
      hasAudio: Boolean(audioStream),
      nbFrames: Number.isFinite(nbFrames) ? nbFrames : 0,
      codecName: videoStream?.codec_name || null,
    };
  } catch {
    return {
      durationSec: 0,
      hasVideo: false,
      hasAudio: false,
      nbFrames: 0,
      codecName: null,
    };
  }
}

export async function transcodeToWhatsAppOpus(
  inputPath,
  {
    startSec = 0,
    durationSec = null,
    maxDurationSec = DEFAULT_MAX_DURATION_SEC,
    ffmpegBin = process.env.FFMPEG_BIN || 'ffmpeg',
    ffprobeBin = process.env.FFPROBE_BIN || 'ffprobe',
  } = {}
) {
  const info = await probeMediaInfo(inputPath, ffprobeBin);
  if (!info.hasAudio) {
    return null;
  }

  const start = Math.max(0, Number(startSec) || 0);
  const maxDur = Math.max(0.5, Number(maxDurationSec) || DEFAULT_MAX_DURATION_SEC);
  let targetDur =
    durationSec != null && Number(durationSec) > 0
      ? Math.min(Number(durationSec), maxDur)
      : maxDur;

  if (info.durationSec > 0) {
    const avail = Math.max(0.2, info.durationSec - start);
    targetDur = Math.min(targetDur, avail);
  }

  const tmpOut = path.join(tmpdir(), `wpss_aud_${randomBytes(6).toString('hex')}.ogg`);
  try {
    for (const bitrate of ['32k', '24k', '16k', '12k']) {
      const args = ['-y', '-hide_banner', '-loglevel', 'error'];
      if (start > 0) args.push('-ss', start.toFixed(3));
      args.push('-i', inputPath);
      if (targetDur > 0) args.push('-t', targetDur.toFixed(3));
      args.push(
        '-vn',
        '-map',
        '0:a:0',
        '-af',
        'afade=t=in:st=0:d=0.008',
        '-ar',
        '48000',
        '-ac',
        '1',
        '-c:a',
        'libopus',
        '-b:a',
        bitrate,
        '-vbr',
        'on',
        '-f',
        'ogg',
        tmpOut
      );

      await execFile(ffmpegBin, args, { timeout: 45_000 });
      const oggBuffer = await fs.readFile(tmpOut);
      if (oggBuffer.length <= MAX_STICKER_AUDIO_BYTES || bitrate === '12k') {
        if (oggBuffer.length > MAX_STICKER_AUDIO_BYTES) {
          throw new Error(`Ses dosyası (${oggBuffer.length} bayt) 950 KB sınırını aşıyor`);
        }
        const outInfo = await probeMediaInfo(tmpOut, ffprobeBin);
        const actualDur = outInfo.durationSec || targetDur || 1;
        const seconds = Math.max(1, Math.round(actualDur));
        const soundSha256 = createHash('sha256').update(oggBuffer).digest('base64');
        return { oggBuffer, durationSec: actualDur, seconds, soundSha256 };
      }
    }
  } finally {
    await safeUnlink(tmpOut);
  }

  throw new Error('Ses Opus formatına dönüştürülemedi');
}

export async function transcodeToStickerWebp(
  filePath,
  {
    hasAudio = false,
    targetDurationSec = 0,
    startSec = 0,
    fit = 'contain',
    meta = null,
    ffmpegBin = process.env.FFMPEG_BIN || 'ffmpeg',
    ffprobeBin = process.env.FFPROBE_BIN || 'ffprobe',
  } = {}
) {
  const ext = path.extname(filePath).toLowerCase().replace(/^\./, '');
  const info = await probeMediaInfo(filePath, ffprobeBin);
  const finalMeta = meta || buildStickerMetadata();
  const isStaticImage =
    STATIC_IMAGE_EXTS.has(ext) ||
    (!info.durationSec && info.nbFrames <= 1 && ext !== 'gif' && ext !== 'webp');

  const tmpOut = path.join(tmpdir(), `wpss_vis_${randomBytes(6).toString('hex')}.webp`);

  try {
    if (!isStaticImage) {
      const dur = Math.max(
        0.5,
        Math.min(
          Number(targetDurationSec) || info.durationSec || 6,
          DEFAULT_MAX_DURATION_SEC
        )
      );
      const presets = [
        [512, 15, 72],
        [512, 12, 55],
        [512, 10, 42],
        [384, 10, 40],
        [320, 8, 32],
        [256, 8, 25],
      ];
      const cap = hasAudio ? MAX_SOUND_STICKER_WEBP_BYTES : MAX_PLAIN_ANIMATED_WEBP_BYTES;

      for (const [side, fps, q] of presets) {
        const scaleFilter =
          fit === 'cover'
            ? `fps=${fps},scale=${side}:${side}:force_original_aspect_ratio=increase,crop=${side}:${side},format=rgba`
            : `fps=${fps},scale=${side}:${side}:force_original_aspect_ratio=decrease,pad=${side}:${side}:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=rgba`;

        const args = ['-y', '-hide_banner', '-loglevel', 'error'];
        if (startSec > 0) args.push('-ss', Number(startSec).toFixed(3));
        args.push(
          '-i',
          filePath,
          '-t',
          dur.toFixed(3),
          '-an',
          '-vf',
          scaleFilter,
          '-c:v',
          'libwebp_anim',
          '-loop',
          '0',
          '-q:v',
          String(q),
          tmpOut
        );

        await execFile(ffmpegBin, args, { timeout: 60_000 });
        const rawWebp = await fs.readFile(tmpOut);
        const withExif = injectWhatsAppExif(rawWebp, finalMeta, {
          forceAnimatedDurationMs: hasAudio ? Math.round(dur * 1000) : 0,
        });

        if (withExif.length <= cap || side === 256) {
          if (withExif.length > MAX_SOUND_STICKER_WEBP_BYTES) {
            throw new Error(`Animasyonlu WebP (${withExif.length} bayt) 950 KB sınırını aşıyor`);
          }
          const parsed = parseWebpInfo(withExif);
          return { webpBuffer: withExif, ...parsed };
        }
      }
    }

    // Sabit görsel (PNG/JPG vb.)
    const maxBytes = hasAudio ? MAX_SOUND_STICKER_WEBP_BYTES : MAX_PLAIN_STATIC_WEBP_BYTES;
    const animDurMs = hasAudio
      ? Math.max(500, Math.min(10_000, Math.round((targetDurationSec || 2.5) * 1000)))
      : 0;

    for (const q of [85, 72, 58, 42, 28, 18]) {
      const scaleFilter =
        fit === 'cover'
          ? `scale=${STICKER_SIDE_PX}:${STICKER_SIDE_PX}:force_original_aspect_ratio=increase,crop=${STICKER_SIDE_PX}:${STICKER_SIDE_PX},format=rgba`
          : `scale=${STICKER_SIDE_PX}:${STICKER_SIDE_PX}:force_original_aspect_ratio=decrease,pad=${STICKER_SIDE_PX}:${STICKER_SIDE_PX}:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=rgba`;

      const args = [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        filePath,
        '-vf',
        scaleFilter,
        '-frames:v',
        '1',
        '-c:v',
        'libwebp',
        '-lossless',
        '0',
        '-q:v',
        String(q),
        tmpOut,
      ];

      await execFile(ffmpegBin, args, { timeout: 30_000 });
      const rawWebp = await fs.readFile(tmpOut);
      const withExif = injectWhatsAppExif(rawWebp, finalMeta, {
        forceAnimatedDurationMs: animDurMs,
      });

      if (withExif.length <= maxBytes || q === 18) {
        const parsed = parseWebpInfo(withExif);
        return { webpBuffer: withExif, ...parsed };
      }
    }
  } finally {
    await safeUnlink(tmpOut);
  }

  throw new Error('Görsel WhatsApp boyut sınırları içinde WebP formatına çevrilemedi');
}

/**
 * Video veya Görsel (+ opsiyonel harici ses) dosyasından/buffer'ından
 * WhatsApp Sesli Çıkartma (WebP + EXIF 0x5741 + Ogg/Opus) üretir.
 */
export async function createSoundSticker({
  filePath = null,
  fileBuffer = null,
  fileExt = 'mp4',
  audioPath = null,
  audioBuffer = null,
  audioExt = 'ogg',
  useVideoAudio = true,
  emojis = ['🔊'],
  packName = 'Sesli Stickerlar',
  publisher = 'WP Sesli Sticker',
  fit = 'contain',
  startSec = 0,
  durationSec = null,
  maxDurationSec = DEFAULT_MAX_DURATION_SEC,
} = {}) {
  let tempVisualPath = null;
  let tempAudioPath = null;

  try {
    let visualSource = filePath;
    if (!visualSource && fileBuffer) {
      const cleanExt = String(fileExt || 'mp4').replace(/^\./, '') || 'mp4';
      tempVisualPath = path.join(
        tmpdir(),
        `wpss_in_${randomBytes(6).toString('hex')}.${cleanExt}`
      );
      await fs.writeFile(tempVisualPath, fileBuffer);
      visualSource = tempVisualPath;
    }

    if (!visualSource) {
      throw new Error('Dönüştürülecek video veya görsel bulunamadı');
    }

    let audioSource = audioPath;
    if (!audioSource && audioBuffer) {
      const cleanAudExt = String(audioExt || 'ogg').replace(/^\./, '') || 'ogg';
      tempAudioPath = path.join(
        tmpdir(),
        `wpss_ain_${randomBytes(6).toString('hex')}.${cleanAudExt}`
      );
      await fs.writeFile(tempAudioPath, audioBuffer);
      audioSource = tempAudioPath;
    } else if (!audioSource && useVideoAudio) {
      audioSource = visualSource;
    }

    let audioResult = null;
    if (audioSource) {
      audioResult = await transcodeToWhatsAppOpus(audioSource, {
        startSec: audioSource === visualSource ? startSec : 0,
        durationSec,
        maxDurationSec,
      });
    }

    const defaultEmoji = audioResult ? '🔊' : '✨';
    const emojiList = Array.isArray(emojis) && emojis.length
      ? emojis
      : [String(emojis || defaultEmoji).trim() || defaultEmoji];

    const exifMeta = buildStickerMetadata({
      packName,
      publisher,
      emojis: emojiList,
      soundSha256: audioResult?.soundSha256 || null,
    });

    const webpResult = await transcodeToStickerWebp(visualSource, {
      hasAudio: Boolean(audioResult),
      targetDurationSec: audioResult?.durationSec || durationSec || 0,
      startSec,
      fit,
      meta: exifMeta,
    });

    return {
      webpBuffer: webpResult.webpBuffer,
      width: webpResult.width,
      height: webpResult.height,
      isAnimated: webpResult.isAnimated,
      emojis: emojiList,
      exifMeta,
      audioBuffer: audioResult?.oggBuffer || null,
      audioSeconds: audioResult?.seconds || null,
      audioDurationSec: audioResult?.durationSec || 0,
      audioMimetype: audioResult ? 'audio/ogg; codecs=opus' : null,
      soundSha256: audioResult?.soundSha256 || null,
      hasAudio: Boolean(audioResult),
    };
  } finally {
    await safeUnlink(tempVisualPath);
    await safeUnlink(tempAudioPath);
  }
}
