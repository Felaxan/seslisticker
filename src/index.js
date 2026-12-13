import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WhatsAppSoundStickerBot } from './bot.js';
import { existsSync } from 'node:fs';
import { createWebServer } from './server.js';
import { ChannelPublisher, channelPublisherConfig } from './channel-publisher.js';

if (existsSync('.env')) process.loadEnvFile('.env');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3030;

async function main() {
  console.log('====================================================');
  console.log(' 🔊 WP Sesli Sticker Botu & Web Stüdyosu Başlatılıyor');
  console.log('====================================================');

  const bot = new WhatsAppSoundStickerBot({
    authDir: path.resolve(__dirname, '../auth_info'),
  });

  const { url } = await createWebServer(bot, { port: PORT });
  console.log(`🌐 Web Arayüzü Hazır: ${url}`);
  console.log('   Tarayıcınızdan bu adresi açarak QR kodu okutabilir ve video yükleyebilirsiniz.\n');

  await bot.start();

  const channelConfig = channelPublisherConfig();
  if (channelConfig) {
    new ChannelPublisher(bot, {
      ...channelConfig,
      stateFile: path.resolve(__dirname, '../channel-posted.json'),
    }).start();
    console.log(`📣 Sticker kanalı yayını açık: ${channelConfig.siteUrl}`);
  }
}

main().catch((err) => {
  console.error('Başlatma hatası:', err);
  process.exit(1);
});
