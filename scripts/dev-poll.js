// โหมดทดสอบในเครื่อง: ดึงข้อความจาก Telegram เอง (ไม่ต้องมีเว็บ) — กด Ctrl+C เพื่อหยุด
// ถ้าเคยตั้ง webhook ไว้ (ขึ้น Vercel แล้ว) โหมดนี้จะปิด webhook ชั่วคราว → รัน npm run set-webhook ใหม่หลังทดสอบเสร็จ
import { handleUpdate } from '../lib/bot.js';
import { env } from '../lib/env.js';
import { tg } from '../lib/telegram.js';

if (!env.botToken) {
  console.error('❌ ยังไม่ได้ใส่ TELEGRAM_BOT_TOKEN ในไฟล์ .env');
  process.exit(1);
}
const me = await tg('getMe');
const hook = await tg('getWebhookInfo');
if (hook.url) {
  console.log(`⚠ ปิด webhook (${hook.url}) ชั่วคราวเพื่อทดสอบในเครื่อง`);
  await tg('deleteWebhook');
}
console.log(`🤖 @${me.username} พร้อมแล้ว — ทักบอทใน Telegram ได้เลย (Ctrl+C เพื่อหยุด)`);
if (!env.ownerChatId) console.log('ℹ ยังไม่ได้ใส่ TELEGRAM_CHAT_ID — ทักบอทแล้วบอทจะบอกเลขให้');

let offset = 0;
for (;;) {
  try {
    const updates = await tg('getUpdates', { offset, timeout: 30 });
    for (const u of updates) {
      offset = u.update_id + 1;
      const t = u.message?.text ?? '';
      console.log(`📩 ${t.slice(0, 60).replace(/\n/g, ' ')}`);
      await handleUpdate(u).catch((e) => console.error('  ❌', e.message));
    }
  } catch (e) {
    console.error('poll error:', e.message);
    await new Promise((r) => setTimeout(r, 3000));
  }
}
