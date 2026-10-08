// ตรรกะบอท — ใช้ร่วมกันทั้ง webhook บน Vercel (api/telegram.js) และโหมดทดสอบในเครื่อง (scripts/dev-poll.js)
import { FLOW_MODES, writeContent } from './content.js';
import { env } from './env.js';
import { buildIdeas, IDEA_TYPES } from './ideas.js';
import { remindersFor } from './reminders.js';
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
/idea — ไอเดียโพสต์เพจที่ไม่ใช่โพสต์ขาย 3 แบบ (ทริก / โพล / ตามฤดูกาล)
<code>/idea จัดห้องนอน</code> — ระบุหัวข้อเองได้
/help — วิธีใช้`;

const MAX_ITEMS = 5;

function isOwner(chatId) {
  return env.ownerChatId && String(chatId) === env.ownerChatId;
}

export async function sendBrief(chatId) {
  const b = await buildBrief();
  const lines = [
    `☀️ <b>วันนี้หาอะไรขายดี</b> · ${b.now.d}/${b.now.m}/${b.now.y}`,
    ...remindersFor(b.now).map((r) => `\n📌 <b>${esc(r)}</b>\n`),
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
  lines.push('💬 โพสต์เพจวันนี้ยังไม่มีไอเดีย? พิมพ์ /idea');
  await send(chatId, lines.join('\n'));
}

export async function sendIdeas(chatId, topic = '') {
  const { posts, source } = await buildIdeas(topic);
  await send(
    chatId,
    `💬 <b>ไอเดียโพสต์เพจ (ไม่ขายของ)</b>${topic ? ` · หัวข้อ: ${esc(topic)}` : ''}\nเลือกลง 1 โพสต์ — แตะกล่องเพื่อก๊อป · สัดส่วนที่ดี: โพสต์ให้ความรู้ 60–70% / ขาย 30–40%`,
  );
  for (const p of posts) {
    const label = IDEA_TYPES.find((t) => t.key === p.type)?.label ?? '💡';
    const tags = p.hashtags.map((t) => `#${t}`).join(' ');
    await send(
      chatId,
      [
        `${label}${p.title ? ` — <b>${esc(p.title)}</b>` : ''}`,
        `<pre>${esc(tags ? `${p.caption}\n\n${tags}` : p.caption)}</pre>`,
        p.image ? `🖼 รูปประกอบ: ${esc(p.image)}` : '',
        p.product
          ? `🛒 ต่อยอดขาย: <a href="${shopeeSearch(p.product)}">${esc(p.product)}</a> → เลือกชิ้นที่ดี แชร์ลิงก์มาให้บอททำโพสต์ขาย`
          : '',
      ]
        .filter(Boolean)
        .join('\n'),
    );
  }
  if (source === 'template') await send(chatId, '<i>โควตา AI วันนี้หมด — ใช้ไอเดียพื้นฐานไปก่อน</i>');
}

function postText(item, c) {
  const tags = c.hashtags.map((t) => `#${t}`).join(' ');
  return `${c.hook}\n\n${c.caption}\n\n🛒 ${item.url}\n\n${tags}`;
}

async function replyProduct(chatId, item, note) {
  const c = await writeContent(item, note);
  const other = item.platform === 'shopee' ? 'TikTok Shop' : 'Shopee';
  const otherLink = item.platform === 'shopee' ? tiktokSearch(c.searchTerm) : shopeeSearch(c.searchTerm);

  const tags = c.hashtags.map((t) => `#${t}`).join(' ');

  // 1) รูปสินค้าจริง — ใช้เป็นเฟรมแรกของ AI ภาพ→วิดีโอ
  if (item.image) {
    await tg('sendPhoto', {
      chat_id: chatId,
      photo: item.image,
      caption: '🖼 รูปสินค้า — กดค้าง → บันทึก แล้วอัปเข้าแอป AI เป็น "ภาพเริ่มต้น"',
    }).catch(() => {});
  }

  // 2) ชุดโพสต์คลิป TikTok / Shopee Video
  await send(
    chatId,
    [
      `✅ <b>${esc(item.name || 'สินค้า')}</b>${item.price ? ` · ฿${item.price.toLocaleString('th-TH')}` : ''}`,
      '',
      `🎬 <b>ชื่อคลิป</b>: <code>${esc(c.clip.title)}</code>`,
      '',
      '📝 <b>แคปชันใต้คลิป</b> (TikTok / Shopee Video)',
      `<pre>${esc(`${c.clip.caption}\n\n${tags} #ลิงก์นายหน้า`)}</pre>`,
      '🔤 <b>ตัวหนังสือบนจอ</b> (เรียงตามเวลา)',
      ...c.clip.overlays.map((s, i) => `${i + 1}. ${esc(s)}`),
    ].join('\n'),
  );

  // 3) บทพากย์ + prompt AI วิดีโอ
  await send(
    chatId,
    [
      '🎙 <b>บทพากย์</b> → วางในเสียง AI อ่านข้อความ (CapCut: ข้อความ → อ่านออกเสียง)',
      `<pre>${esc(c.clip.voiceover)}</pre>`,
      '🤖 <b>Prompt ทำวิดีโอ</b> → อัปรูปสินค้า แล้ววาง prompt ทีละช็อต',
      'Google Flow: กด<b>ชื่อโมเดล</b>ในช่อง prompt → เลือกโหมดตามช็อต · ตั้ง <b>9:16 · Veo Lite (ลอง) / Fast (ตัวจริง) · Outputs 1</b>',
      'Frames: อัปรูปที่ "+ Add start frame" (ช่อง end frame ปล่อยว่าง) · Ingredients: กด Add ใส่รูปสินค้า',
      ...c.clip.shots.map((s, i) => `ช็อต ${i + 1} · Flow: <b>${FLOW_MODES[i] ?? 'Video → Frames'}</b>\n<pre>${esc(s)}</pre>`),
      '⚠️ ถ้าสินค้าในวิดีโอเพี้ยน (สี/โลโก้เปลี่ยน) ทิ้งช็อตนั้น ใช้รูปนิ่งซูมแทน',
    ].join('\n'),
  );

  // 4) เอาเข้าตะกร้า + โพสต์ FB/LINE (รอง)
  await send(
    chatId,
    [
      '🧺 <b>เอาเข้าตะกร้า</b>',
      item.platform === 'shopee'
        ? '• Shopee Video: อัปคลิป → "เพิ่มสินค้า" → ค้นหา/วางลิงก์สินค้านี้'
        : '• TikTok: เพิ่มสินค้านี้เข้าโชว์เคส → ตอนโพสต์กด "เพิ่มลิงก์" → สินค้า',
      `• ${other}: ค้น <code>${esc(c.searchTerm)}</code> → <a href="${otherLink}">เปิดค้นหา</a> → ตัวราคาใกล้กัน ดาว ≥ 4.5 → เพิ่มเข้าตะกร้า/โชว์เคส`,
      '• TikTok: ตอนโพสต์เปิด <b>"เนื้อหาที่สร้างโดย AI"</b> (ตั้งค่าเพิ่มเติม) — คลิป AI ที่ไม่ติดป้ายเสี่ยงโดนลบ',
      '',
      '📋 <b>โพสต์ Facebook / LINE</b> (ถ้าจะลงด้วย)',
      `<pre>${esc(postText(item, c))}</pre>`,
      `<i>เขียนโดย ${c.source}${c.source === 'template' ? ' (โควตา AI วันนี้หมด — เนื้อหาจะเรียบๆ)' : ''}</i>`,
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
  if (/^\/idea\b/.test(text)) {
    await tg('sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => {});
    return sendIdeas(chatId, text.replace(/^\/idea(@\w+)?/, '').trim());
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
