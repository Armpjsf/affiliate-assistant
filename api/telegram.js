// Webhook ของ Telegram บน Vercel — Telegram ยิงข้อความที่คุณส่งหาบอทมาที่นี่
import { handleUpdate } from '../lib/bot.js';
import { env } from '../lib/env.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(200).send('ok');
  // กันคนอื่นยิงปลอม: Telegram จะแนบ secret ที่เราตั้งตอน setWebhook มาด้วย
  if (env.webhookSecret && req.headers['x-telegram-bot-api-secret-token'] !== env.webhookSecret) {
    return res.status(401).send('unauthorized');
  }
  try {
    await handleUpdate(req.body ?? {});
  } catch (err) {
    console.error('handleUpdate failed', err);
  }
  // ตอบ 200 เสมอ ไม่งั้น Telegram จะส่งข้อความเดิมซ้ำ
  res.status(200).send('ok');
}
