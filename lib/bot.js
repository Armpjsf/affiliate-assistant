// ตรรกะบอท — ใช้ร่วมกันทั้ง webhook บน Vercel (api/telegram.js) และโหมดทดสอบในเครื่อง (scripts/dev-poll.js)
import { writeContent } from './content.js';
import { env } from './env.js';
import { enrich, parseShared } from './parse.js';
import { esc, send, tg } from './telegram.js';
import { buildBrief, shopeeSearch, tiktokSearch } from './trends.js';

const HELP = `🛍 <b>ผู้ช่วยนายหน้า</b>

<b>วิธีใช้</b>
1. ในแอป Shopee/TikTok Shop เปิดสินค้า → กด <b>แชร์</b> → <b>คัดลอกลิงก์</b>
2. วางส่งให้บอทนี้ (ส่งทีละหลายลิงก์ได้)
3. บอทตอบกลับ: โพสต์พร้อมลิงก์ + สคริปต์คลิป + คำค้นหาในอีกแอป

💡 อยากกำหนดมุมเล่า พิมพ์บรรทัดที่ขึ้นต้นด้วย "เน้น" เช่น
<code>เน้นคนอยู่คอนโด ห้องเล็ก</code>
<code>https://s.shopee.co.th/xxxx</code>

ถ้าลิงก์ไม่มีชื่อสินค้ามาด้วย พิมพ์ชื่อไว้หน้าลิงก์ได้เลย

<b>คำสั่ง</b>
/trend — วันนี้ควรหาสินค้าอะไร
/help — วิธีใช้`;

const MAX_ITEMS = 5;

function isOwner(chatId) {
  return env.ownerChatId && String(chatId) === env.ownerChatId;
}

export async function sendBrief(chatId) {
  const b = await buildBrief();
  const lines = [
    `☀️ <b>วันนี้หาอะไรขายดี</b> · ${b.now.d}/${b.now.m}/${b.now.y}`,
    ...b.season.events.map((e) => `📅 ${esc(e)}`),
    '',
    ...b.picks.map(
      (p, i) =>
        `${i + 1}. <b>${esc(p.keyword)}</b> <i>${esc(p.niche)}</i>\n   ${esc(p.why)}\n   🟠 <a href="${shopeeSearch(p.keyword)}">Shopee (ขายดี)</a> · ⚫ <a href="${tiktokSearch(p.keyword)}">TikTok</a>`,
    ),
  ];
  if (b.trends.length) lines.push('', `🔎 <b>Google เทรนด์ไทย:</b> ${esc(b.trends.slice(0, 8).map((t) => t.title).join(' · '))}`);
  if (b.tip) lines.push('', `💡 ${esc(b.tip)}`);
  lines.push('', 'เลือก 1–3 ชิ้นที่ <b>ดาว ≥ 4.5 และขายแล้วหลักพัน</b> → กดแชร์ → ส่งลิงก์มาที่นี่');
  await send(chatId, lines.join('\n'));
}

function postText(item, c) {
  const tags = c.hashtags.map((t) => `#${t}`).join(' ');
  return `${c.hook}\n\n${c.caption}\n\n🛒 ${item.url}\n\n${tags}`;
}

async function replyProduct(chatId, item, note) {
  const c = await writeContent(item, note);
  const other = item.platform === 'shopee' ? 'TikTok Shop' : 'Shopee';
  const otherLink = item.platform === 'shopee' ? tiktokSearch(c.searchTerm) : shopeeSearch(c.searchTerm);

  // รูปสินค้า — กดค้างเพื่อบันทึกไว้ใช้ทำโพสต์/ปกคลิป
  if (item.image) {
    await tg('sendPhoto', { chat_id: chatId, photo: item.image, caption: '🖼 รูปสินค้า (กดค้าง → บันทึก ไว้ใช้ประกอบโพสต์)' }).catch(() => {});
  }

  await send(
    chatId,
    [
      `✅ <b>${esc(item.name || 'สินค้า')}</b>${item.price ? ` · ฿${item.price.toLocaleString('th-TH')}` : ''}`,
      '',
      '📋 <b>โพสต์ Facebook / LINE</b> (แตะกล่องเพื่อก๊อป)',
      `<pre>${esc(postText(item, c))}</pre>`,
    ].join('\n'),
  );

  await send(
    chatId,
    [
      `🎬 <b>คลิป</b> — ลงได้ทั้ง TikTok · Shopee Video · Reels`,
      `ชื่อคลิป: <code>${esc(c.video.title)}</code>`,
      `Hook: ${esc(c.hook)}`,
      ...c.video.script.map((s) => `• ${esc(s)}`),
      `CTA: ${esc(c.video.cta)}`,
      '',
      '🧺 <b>เอาเข้าตะกร้า</b>',
      item.platform === 'shopee'
        ? '• Shopee Video: อัปคลิป → "เพิ่มสินค้า" → ค้นหา/วางลิงก์สินค้านี้'
        : '• TikTok: เพิ่มสินค้านี้เข้าโชว์เคส → ตอนโพสต์กด "เพิ่มลิงก์" → สินค้า',
      `• ${other}: ค้นคำว่า <code>${esc(c.searchTerm)}</code> → <a href="${otherLink}">เปิดค้นหา</a> → เลือกตัวราคาใกล้กัน ดาว ≥ 4.5 แล้วเพิ่มเข้าตะกร้า/โชว์เคส`,
      '',
      `<i>เขียนโดย ${c.source}${c.source === 'template' ? ' (ยังไม่ได้ตั้ง AI — แคปชันจะเรียบๆ)' : ''}</i>`,
    ].join('\n'),
  );
}

export async function handleUpdate(update) {
  const msg = update.message ?? update.edited_message;
  if (!msg?.chat) return;
  const chatId = msg.chat.id;
  const text = (msg.text ?? msg.caption ?? '').trim();

  if (!env.ownerChatId) {
    await send(chatId, `👋 ตั้งค่าบอทให้เสร็จก่อน\nใส่ค่านี้ใน <code>TELEGRAM_CHAT_ID</code>\n<code>${chatId}</code>`);
    return;
  }
  if (!isOwner(chatId)) {
    await send(chatId, 'บอทนี้เป็นบอทส่วนตัว 🙏');
    return;
  }

  if (/^\/(start|help)\b/.test(text)) return send(chatId, HELP);
  if (/^\/trend\b/.test(text)) {
    await tg('sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => {});
    return sendBrief(chatId);
  }

  // บรรทัดที่ขึ้นต้นด้วย "เน้น" = คำแนะนำมุมเล่าเรื่อง ไม่ใช่ชื่อสินค้า
  const lines = text.split('\n');
  const note = lines.filter((l) => /^\s*เน้น/.test(l)).join(' ').trim();
  const items = parseShared(lines.filter((l) => !/^\s*เน้น/.test(l)).join('\n'));
  if (!items.length) {
    return send(chatId, 'ยังไม่เจอลิงก์ Shopee/TikTok ในข้อความ 🤔\nกดแชร์สินค้าในแอป → คัดลอกลิงก์ → วางที่นี่\nหรือพิมพ์ /help');
  }

  if (items.length > MAX_ITEMS) await send(chatId, `ทำให้ ${MAX_ITEMS} ลิงก์แรกก่อนนะ (ส่งมา ${items.length})`);
  for (const raw of items.slice(0, MAX_ITEMS)) {
    await tg('sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => {});
    const item = await enrich(raw);
    if (!item.name) {
      await send(chatId, `ลิงก์นี้ไม่มีชื่อสินค้ามาด้วย 🙏 ส่งใหม่โดยพิมพ์ชื่อไว้หน้าลิงก์\n<code>ชื่อสินค้า ${esc(item.url)}</code>`);
      continue;
    }
    try {
      await replyProduct(chatId, item, note);
    } catch (err) {
      console.error(err);
      await send(chatId, `ทำโพสต์ไม่สำเร็จ: ${esc(err.message)}`);
    }
  }
}
