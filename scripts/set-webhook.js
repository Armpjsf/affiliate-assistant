// หลัง deploy ขึ้น Vercel: บอก Telegram ให้ส่งข้อความไปที่ <BOT_URL>/api/telegram
import { env } from '../lib/env.js';
import { tg } from '../lib/telegram.js';

const base = (process.env.BOT_URL ?? '').trim().replace(/\/$/, '');
if (!base.startsWith('https://')) {
  console.error('❌ ใส่ BOT_URL=https://<ชื่อโปรเจกต์>.vercel.app ใน .env ก่อน');
  process.exit(1);
}
await tg('setWebhook', {
  url: `${base}/api/telegram`,
  secret_token: env.webhookSecret || undefined,
  allowed_updates: ['message', 'edited_message'],
  drop_pending_updates: true,
});
await tg('setMyCommands', {
  commands: [
    { command: 'trend', description: 'วันนี้ควรหาสินค้าอะไร' },
    { command: 'idea', description: 'ไอเดียโพสต์เพจที่ไม่ใช่โพสต์ขาย' },
    { command: 'help', description: 'วิธีใช้' },
  ],
});
console.log('✅ ตั้ง webhook แล้ว:', (await tg('getWebhookInfo')).url);
