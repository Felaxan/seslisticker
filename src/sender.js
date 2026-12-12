import * as baileys from '@whiskeysockets/baileys';
import { createSoundSticker } from './converter.js';
import {
  installSoundStickerCodec,
  registerPendingSoundSticker,
  unregisterPendingSoundSticker,
} from './wire.js';

/**
 * Aktif Baileys bağlantısı üzerinden gerçek WhatsApp Sesli Çıkartma (Sound Sticker) gönderir.
 */
export async function sendSoundSticker(sock, jid, options = {}) {
  if (!sock || typeof sock.relayMessage !== 'function' || typeof sock.waUploadToServer !== 'function') {
    throw new Error('Aktif bir WhatsApp (Baileys) bağlantısı yok');
  }
  if (!jid) {
    throw new Error('Hedef sohbet JID adresi gerekli');
  }

  const { proto, generateWAMessage, prepareWAMessageMedia } = baileys;
  installSoundStickerCodec(proto);

  const media = options.preparedMedia || (await createSoundSticker(options));

  const userJid = sock.authState?.creds?.me?.id || sock.user?.id;
  if (!userJid) {
    throw new Error('WhatsApp oturumu henüz doğrulanmamış');
  }

  const stickerContent = {
    sticker: media.webpBuffer,
    width: media.width,
    height: media.height,
    isAnimated: media.isAnimated,
    mimetype: 'image/webp',
  };

  let audioBytes = null;
  if (media.audioBuffer) {
    const audioPrepared = await prepareWAMessageMedia(
      {
        audio: media.audioBuffer,
        mimetype: media.audioMimetype || 'audio/ogg; codecs=opus',
        ptt: false,
        ...(media.audioSeconds != null ? { seconds: media.audioSeconds } : {}),
      },
      {
        upload: sock.waUploadToServer,
        logger: sock.logger,
        jid,
      }
    );
    const audioMsg = audioPrepared.audioMessage;
    audioBytes = proto.Message.AudioMessage.encode(audioMsg).finish();
  }

  const fullMsg = await generateWAMessage(jid, stickerContent, {
    userJid,
    upload: sock.waUploadToServer,
    logger: sock.logger,
    quoted: options.quoted,
  });

  let pendingAttachment = null;
  if (fullMsg.message?.stickerMessage) {
    fullMsg.message.stickerMessage.stickerSentTs = Date.now();

    if (audioBytes) {
      pendingAttachment = registerPendingSoundSticker(fullMsg.message.stickerMessage, {
        audioBytes,
        premium: 0,
        emojis: (media.emojis || ['🔊']).join(''),
      });
    }
  }

  try {
    await sock.relayMessage(jid, fullMsg.message, {
      messageId: fullMsg.key.id,
    });
  } catch (err) {
    if (pendingAttachment && fullMsg.message?.stickerMessage) {
      unregisterPendingSoundSticker(fullMsg.message.stickerMessage, pendingAttachment);
    }
    throw err;
  }

  return {
    messageId: fullMsg.key.id,
    hasAudio: Boolean(audioBytes),
    isAnimated: media.isAnimated,
    webpBytes: media.webpBuffer.length,
    audioBytes: media.audioBuffer?.length || 0,
    audioSeconds: media.audioSeconds || 0,
    soundSha256: media.soundSha256 || null,
  };
}
