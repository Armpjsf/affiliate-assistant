// Vercel Cron เรียกทุกเช้า 06:00 (เวลาไทย) → ส่งสรุป "วันนี้หาอะไรขายดี"
import { sendBrief } from '../lib/bot.js';
import { env } from '../lib/env.js';

export default async function handler(req, res) {
  if (env.cronSecret && req.headers.authorization !== `Bearer ${env.cronSecret}`) {
    return res.status(401).send('unauthorized');
  }
  if (!env.ownerChatId) return res.status(400).send('TELEGRAM_CHAT_ID not set');
  await sendBrief(env.ownerChatId);
  res.status(200).send('sent');
}
