import { config } from './config.ts';
import type { Pick } from './types.ts';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function call(method: string, body: Record<string, unknown>) {
  const res = await fetch(`https://api.telegram.org/bot${config.telegram.token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: config.telegram.chatId, parse_mode: 'HTML', ...body }),
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await res.json()) as { ok: boolean; description?: string };
  if (!data.ok) throw new Error(`Telegram ${method}: ${data.description}`);
}

/** ขั้นตอนเอาสินค้าเข้าตะกร้าเอง — ทำในแอปมือถือ (ไม่มี API ให้ทำแทน) */
export function basketSteps(p: Pick) {
  return {
    shopee: [
      `ลิงก์สินค้า: ${p.productLink}`,
      'โพสต์ Facebook/LINE → ใช้ลิงก์ 🛒 ในโพสต์ได้เลย (ผูกรหัสนายหน้าแล้ว)',
      'Shopee Video → อัปคลิป → "เพิ่มสินค้า" → วางลิงก์สินค้าด้านบน',
    ],
    tiktok: [
      `ค้นในแอป: TikTok Shop → ศูนย์นายหน้า/Creator → Product Marketplace → "${p.copy.searchTerm}"`,
      `เทียบราคาใกล้ ~฿${p.price.toLocaleString('th-TH')} + ดาว ≥ 4.5 + ดู % ค่าคอม → กด "เพิ่มเข้าโชว์เคส"`,
      'ตอนโพสต์คลิป → "เพิ่มลิงก์" → สินค้า → เลือกตัวในโชว์เคส',
    ],
  };
}

export const telegramEnabled = () => Boolean(config.telegram.token && config.telegram.chatId);

/** ข้อความโพสต์ที่ก๊อปไปวางได้ทันที (แคปชัน + ลิงก์ + แฮชแท็ก) */
export function postText(p: Pick) {
  return `${p.copy.hook}\n\n${p.copy.caption}\n\n🛒 ${p.affiliateLink}\n\n${p.copy.hashtags.map((t) => `#${t}`).join(' ')}`;
}

export async function sendDaily(picks: Pick[], header: string) {
  await call('sendMessage', { text: header, disable_web_page_preview: true });

  for (const [i, p] of picks.entries()) {
    const info = `<b>${i + 1}. ${esc(p.name.slice(0, 90))}</b>\n${esc(p.reasons.join(' · '))}`;
    if (p.imageUrl) {
      await call('sendPhoto', { photo: p.imageUrl, caption: info }).catch(() => call('sendMessage', { text: info }));
    } else {
      await call('sendMessage', { text: info });
    }
    // แยกข้อความโพสต์ไว้ในกล่อง <pre> → แตะครั้งเดียวก๊อปทั้งก้อน
    await call('sendMessage', {
      text: `📋 <b>โพสต์ Facebook</b> (แตะเพื่อก๊อป)\n<pre>${esc(postText(p))}</pre>`,
      disable_web_page_preview: true,
    });
    const steps = basketSteps(p);
    await call('sendMessage', {
      text: [
        '🧺 <b>เอาเข้าตะกร้า</b>',
        '<b>Shopee</b>',
        ...steps.shopee.map((s) => `• ${esc(s)}`),
        '<b>TikTok Shop</b>',
        ...steps.tiktok.map((s) => `• ${esc(s)}`),
        `🔍 คำค้น (แตะเพื่อก๊อป): <code>${esc(p.copy.searchTerm)}</code>`,
      ].join('\n'),
      disable_web_page_preview: true,
    });
    const tk = p.copy.tiktok;
    await call('sendMessage', {
      text: `🎬 <b>ไอเดียคลิป TikTok</b>\nHook: ${esc(tk.hook)}\n${tk.script.map((s) => `• ${esc(s)}`).join('\n')}\nCTA: ${esc(tk.cta)}`,
    });
  }
}
