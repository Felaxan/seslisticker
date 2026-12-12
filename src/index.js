import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WhatsAppSoundStickerBot } from './bot.js';
import { existsSync } from 'node:fs';
import { createWebServer } from './server.js';
import { GroupPublisher, groupPublisherConfig } from './group-publisher.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3030;

if (existsSync('.env')) process.loadEnvFile('.env');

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

  const groupConfig = groupPublisherConfig();
  if (groupConfig) {
    new GroupPublisher(bot, {
      ...groupConfig,
      stateFile: path.resolve(__dirname, '../group-posted.json'),
    }).start();
    console.log(`📣 Sticker grubu yayını açık: ${groupConfig.siteUrl}`);
  }
}

main().catch((err) => {
  console.error('Başlatma hatası:', err);
  process.exit(1);
});
