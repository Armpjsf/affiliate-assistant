// ตรรกะบอท — ใช้ร่วมกันทั้ง webhook บน Vercel (api/telegram.js) และโหมดทดสอบในเครื่อง (scripts/dev-poll.js)
import { combinedPrompt, writeContent } from './content.js';
import { env } from './env.js';
import { buildIdeas, IDEA_TYPES } from './ideas.js';
import { buildSeries, characterPrompt, scenePrompt } from './series.js';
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
/series — ซีรีส์การ์ตูนแนวตั้ง 3 ตอนจบ + prompt Google Flow ทุกฉาก (ตัวละครพูดไทย)
<code>/series แมวขี้อิจฉา</code> — ใส่ไอเดียเรื่องเอง · แนบลิงก์สินค้าได้ (สอดแทรกใน EP3)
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

/** ส่งข้อความยาว: ตัดแบ่งตามบรรทัดถ้าเกินลิมิต Telegram (4096) — ไม่ตัดกลางกล่อง <pre> */
async function sendBlocks(chatId, blocks) {
  let buf = '';
  for (const b of blocks) {
    if (buf && (buf + '\n' + b).length > 3800) {
      await send(chatId, buf);
      buf = '';
    }
    buf = buf ? `${buf}\n${b}` : b;
  }
  if (buf) await send(chatId, buf);
}

export async function sendSeries(chatId, args = '') {
  // แนบลิงก์สินค้ามาได้ → สอดแทรกใน EP3; ข้อความที่เหลือ = ไอเดียเรื่อง
  const link = parseShared(args)[0];
  const idea = args.replace(/https?:\/\/\S+/g, '').trim();
  const product = link ? await enrich(link) : null;
  if (product && !product.name) product.name = 'สินค้าในลิงก์';

  await send(chatId, `✍️ กำลังเขียนซีรีส์${idea ? ` "${esc(idea)}"` : ''}${product ? ` + สอดแทรก ${esc(product.name)}` : ''}… (ประมาณ 20 วินาที)`);
  const r = await buildSeries(idea, product);
  if (!r) return send(chatId, 'เขียนซีรีส์ไม่สำเร็จ (โควตา AI อาจหมด) ลองใหม่อีกครั้ง หรือพรุ่งนี้ 🙏');
  const s = r.series;

  await sendBlocks(chatId, [
    `🎞 <b>${esc(s.title)}</b> · 3 ตอนจบ`,
    esc(s.logline),
    ...(s.twist ? [`🔑 <b>เฉลยตอนจบ</b> (ไว้รู้คนเดียว): <tg-spoiler>${esc(s.twist)}</tg-spoiler>`] : []),
    '',
    '<b>ตัวละคร</b>',
    ...s.characters.map((c) => `• <b>${esc(c.name || c.id)}</b> — ${esc(c.role)}`),
    '',
    '<b>ทำใน Google Flow</b>',
    '① <b>สร้างตัวละคร (ครั้งเดียว)</b>: ช่อง prompt → กดชื่อโมเดล → โหมด<b>รูปภาพ</b> → วาง prompt ตัวละครด้านล่างทีละตัว → เลือกรูปที่ชอบ → <b>ดาวน์โหลดเก็บไว้</b>',
    '② <b>ทุกฉาก</b>: กดชื่อโมเดล → <b>Video → Ingredients</b> → กด Add ใส่รูปตัวละครที่อยู่ในฉาก → วาง prompt ฉาก → ตั้ง <b>9:16 · Veo Lite (ลอง) / Fast (ตัวจริง) · Outputs 1</b>',
    '③ ครบ 3 ฉาก → <b>Scenebuilder</b> เรียงฉาก 1→2→3 → ดาวน์โหลดเป็นคลิปเดียว',
    '🗣 ตัวละครพูดบทไทยในคลิปเอง ไม่ต้องใส่ซับ · ถ้าออกเสียงเพี้ยน กดสร้างฉากนั้นใหม่',
    `💳 เครดิต: 9 ฉาก ≈ 90 (Lite) – 180 (Fast)`,
    ...(product ? [`🛒 EP3 ติดสินค้า: ${esc(product.name)} — ตอนโพสต์กด "เพิ่มสินค้า"`] : []),
    '',
    '<b>① Prompt ตัวละคร</b>',
    ...s.characters.map((c) => `👤 ${esc(c.name || c.id)}\n<pre>${esc(characterPrompt(c))}</pre>`),
  ]);

  const nameOf = (id) => {
    const c = s.characters.find((x) => x.id === id);
    return c ? c.name || c.nameEn : id;
  };
  for (const ep of s.episodes) {
    const blocks = [`🎬 <b>EP${ep.ep} ${esc(ep.title)}</b>`];
    for (const [i, sc] of ep.scenes.entries()) {
      blocks.push(
        '',
        `<b>ฉาก ${i + 1}</b> · ใส่รูป: ${esc(sc.who.map(nameOf).join(', '))}`,
        `🗣 ${esc(nameOf(sc.speaker))}: "${esc(sc.sub)}"`,
        `<pre>${esc(scenePrompt(s, sc))}</pre>`,
      );
    }
    blocks.push('', `📝 แคปชัน\n<pre>${esc(`${ep.caption}\n#${s.title.replace(/\s+/g, '')} #การ์ตูนสั้น #ซีรีส์สั้น`)}</pre>`);
    await sendBlocks(chatId, blocks);
  }
  await send(chatId, `<i>ลงวันละตอน EP1 → EP2 → EP3 · ติดป้าย AI ทุกตอน · เขียนโดย ${r.source}</i>`);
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
      caption: '🖼 รูปสินค้า — กดค้าง → บันทึก แล้วอัปเข้า Meta AI',
    }).catch(() => {});
  }

  // 2) ชุดโพสต์คลิป TikTok / Shopee Video (Meta AI 5-7 วินาที)
  await send(
    chatId,
    [
      `✅ <b>${esc(item.name || 'สินค้า')}</b>${item.price ? ` · ฿${item.price.toLocaleString('th-TH')}` : ''}`,
      '',
      `🎬 <b>ชื่อคลิป</b>: <code>${esc(c.clip.title)}</code>`,
      '',
      '🗣 <b>บทพากย์คลิปสั้น (พูดจบใน 4-5 วิ ไม่โดนตัด)</b>',
      `<pre>${esc(c.clip.voiceover || c.clip.title)}</pre>`,
      '',
      '📝 <b>แคปชันใต้คลิป</b> (Shopee Video / Reels / TikTok)',
      `<pre>${esc(`${c.clip.caption}\n\n${tags} #ลิงก์นายหน้า`)}</pre>`,
      '🔤 <b>ตัวหนังสือบนจอ</b> (ใส่ในคลิป 1-2 ข้อความ)',
      ...c.clip.overlays.map((s, i) => `${i + 1}. ${esc(s)}`),
    ].join('\n'),
  );

  // 3) ทำคลิปใน Meta AI: อัปรูป + prompt "Animate…" → 1 คลิป 5–7 วิ
  await send(
    chatId,
    [
      '🤖 <b>ทำคลิปใน Meta AI (5-7 วินาที)</b>',
      '1. แอป Meta AI → แตะ <b>Upload</b> → เลือกรูปสินค้าจริง',
      '2. วาง prompt ด้านล่าง → ส่ง',
      `3. แตะ <b>Music</b> เลือกแนว: <b>${esc(c.clip.music)}</b>`,
      '4. บันทึกคลิป → นำไปพากย์เสียงสั้นตามบทด้านบน',
      '',
      '<b>Prompt Meta AI (3 ช็อตเนียนๆ ในคลิปเดียว)</b>',
      `<pre>${esc(combinedPrompt(c.clip.shots))}</pre>`,
    ].join('\n'),
  );

  // 4) โพสต์ Facebook / LINE แบบแนบรูป (พร้อม Prompt เจนรูปใหม่เลี่ยงลิขสิทธิ์)
  await send(
    chatId,
    [
      '📸 <b>Prompt เจนรูปใหม่ลงเพจ (เลี่ยงลิขสิทธิ์รูปจากร้าน)</b>',
      '<i>ก๊อป prompt ไปวางใน Bing Image Creator / Gemini / Midjourney:</i>',
      '',
      '① <b>ภาพคนใช้งานจริง (Lifestyle):</b>',
      `<pre>${esc(c.imagePrompts?.lifestyle || '')}</pre>`,
      '',
      '② <b>ภาพสินค้าสตูดิโอมินิมอล (Minimal Table):</b>',
      `<pre>${esc(c.imagePrompts?.aesthetic || '')}</pre>`,
      '',
      '③ <b>ภาพป้ายยาเปรียบเทียบ (Review Collage):</b>',
      `<pre>${esc(c.imagePrompts?.review || '')}</pre>`,
      '',
      '📋 <b>ข้อความสำหรับโพสต์ลงเพจ Facebook + แปะลิงก์</b>',
      `<pre>${esc(postText(item, c))}</pre>`,
    ].join('\n'),
  );

  // 5) เอาเข้าตะกร้า
  await send(
    chatId,
    [
      '🧺 <b>เอาเข้าตะกร้า</b>',
      item.platform === 'shopee'
        ? '• Shopee Video: อัปคลิป → "เพิ่มสินค้า" → ค้นหา/วางลิงก์สินค้านี้'
        : '• TikTok: เพิ่มสินค้านี้เข้าโชว์เคส → ตอนโพสต์กด "เพิ่มลิงก์" → สินค้า',
      `• ${other}: ค้น <code>${esc(c.searchTerm)}</code> → <a href="${otherLink}">เปิดค้นหา</a> → เลือกตัวรีวิวดี → เพิ่มเข้าตะกร้า`,
      '• ติดป้าย AI ทุกครั้งก่อนโพสต์',
      `<i>เขียนโดย ${c.source}${c.source === 'template' ? ' (โควตา AI วันนี้หมด — ใช้แม่แบบพื้นฐาน)' : ''}</i>`,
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
  if (/^\/series\b/.test(text)) {
    await tg('sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => {});
    return sendSeries(chatId, text.replace(/^\/series(@\w+)?/, '').trim());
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
