// เขียนแคปชันโพสต์ + สคริปต์คลิป TikTok สั้น — Gemini → Ollama → แม่แบบ (ไม่มี AI ก็ยังทำงานได้)
import { config } from './config.ts';
import type { Copy, Scored } from './types.ts';
import { sceneText } from '../lib/content.js';

const NICHE_TAGS: Record<string, string[]> = {
  home: ['ของใช้ในบ้าน', 'บ้านน่าอยู่', 'ของมันต้องมี'],
  gadget: ['แกดเจ็ต', 'ของไอที', 'รีวิวแกดเจ็ต'],
};

function prompt(p: Scored) {
  return `คุณเป็นครีเอเตอร์รีวิวสินค้าไทย สายจริงใจ ไม่โอเวอร์ เขียนคอนเทนต์ affiliate ให้สินค้านี้

สินค้า: ${p.name}
ราคา: ฿${p.price}
คะแนนรีวิว: ${p.rating} | ขายแล้ว ${p.sales} ชิ้น
หมวด: ${p.niche}

กฎ:
- ภาษาไทย เป็นกันเอง เหมือนเพื่อนแนะนำ ไม่ใช่โฆษณาทีวี
- ห้ามอ้างสรรพคุณที่ไม่ได้มาจากชื่อสินค้า ห้ามบอกว่า "ถูกที่สุด" หรือ "ของแท้ 100%"
- caption: 3-5 บรรทัด เน้นว่าแก้ปัญหาอะไรในชีวิตประจำวัน มีอีโมจิพอประมาณ ไม่ต้องใส่ลิงก์
- hook: ประโยคเปิดที่ทำให้หยุดเลื่อน ไม่เกิน 12 คำ
- tiktok.script: 3-5 ฉากสั้นสำหรับคลิป 15-20 วินาที บอกว่าถ่ายอะไร/พูดอะไร
- hashtags: 4-6 อัน ไม่มีเครื่องหมาย #
- searchTerm: คำค้น 2-4 คำ (ประเภทสินค้า + จุดเด่นหลัก) ไว้ค้นหาสินค้าแบบเดียวกันในแอป TikTok Shop ไม่ใส่ชื่อร้าน

ตอบเป็น JSON เท่านั้น:
{"hook":"","caption":"","hashtags":[],"searchTerm":"","tiktok":{"hook":"","script":[],"cta":""}}`;
}

function parse(text: string, source: Copy['source']): Copy {
  const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
  const o = JSON.parse(json);
  if (!o.caption || !o.hook) throw new Error('ข้อมูลไม่ครบ');
  return {
    hook: String(o.hook),
    caption: String(o.caption),
    hashtags: (o.hashtags ?? []).map((t: string) => String(t).replace(/^#/, '').replace(/\s+/g, '')),
    searchTerm: String(o.searchTerm || '').trim(),
    tiktok: {
      hook: String(o.tiktok?.hook || o.hook),
      script: (Array.isArray(o.tiktok?.script) ? o.tiktok.script : []).map(sceneText).filter(Boolean),
      cta: String(o.tiktok?.cta || 'กดตะกร้าดูได้เลย'),
    },
    source,
  };
}

/** คำค้นสำรอง: คีย์เวิร์ดหมวด + คำแรกๆ ของชื่อสินค้า (ตัดตัวเลขสเปกยาวๆ ออก) */
function fallbackSearchTerm(p: Scored) {
  const head = p.name.split(/\s+/).slice(0, 3).join(' ');
  return head.includes(p.keyword) ? head : `${p.keyword} ${head}`.trim();
}

async function viaGemini(p: Scored): Promise<Copy> {
  const { geminiKey, geminiModel } = config.llm;
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt(p) }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.9 },
    }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  return parse(data.candidates?.[0]?.content?.parts?.[0]?.text ?? '', 'gemini');
}

async function viaOllama(p: Scored): Promise<Copy> {
  const { ollamaUrl, ollamaModel } = config.llm;
  const res = await fetch(`${ollamaUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: ollamaModel,
      messages: [{ role: 'user', content: prompt(p) }],
      format: 'json',
      stream: false,
      options: { temperature: 0.8 },
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
  const data = (await res.json()) as { message?: { content?: string } };
  return parse(data.message?.content ?? '', 'ollama');
}

function viaTemplate(p: Scored): Copy {
  const short = p.name.length > 60 ? `${p.name.slice(0, 60)}…` : p.name;
  return {
    hook: `ขายไปแล้ว ${p.sales.toLocaleString('th-TH')} ชิ้น ตัวนี้มีอะไรดี?`,
    caption: `✨ ${short}\n💰 ราคาประมาณ ฿${p.price.toLocaleString('th-TH')}\n⭐ รีวิว ${p.rating.toFixed(1)} จากคนซื้อจริง ขายไปแล้ว ${p.sales.toLocaleString('th-TH')} ชิ้น\n👇 ดูรายละเอียด/ราคาล่าสุดที่ลิงก์`,
    hashtags: [...(NICHE_TAGS[p.niche] ?? []), p.keyword.replace(/\s+/g, ''), 'shopee'],
    searchTerm: fallbackSearchTerm(p),
    tiktok: {
      hook: `ของ ฿${p.price.toLocaleString('th-TH')} ที่คนซื้อไปแล้ว ${p.sales.toLocaleString('th-TH')} ชิ้น`,
      script: ['ฉาก 1: ถือสินค้า/โชว์ภาพสินค้า + พูด hook', 'ฉาก 2: โชว์ปัญหาก่อนใช้', 'ฉาก 3: โชว์ตอนใช้งานจริง', 'ฉาก 4: โชว์ราคา + รีวิวดาว'],
      cta: 'กดตะกร้าเหลืองดูได้เลย',
    },
    source: 'template',
  };
}

let ollamaUp: boolean | undefined;
async function ollamaAvailable() {
  if (ollamaUp !== undefined) return ollamaUp;
  try {
    ollamaUp = (await fetch(`${config.llm.ollamaUrl}/api/tags`, { signal: AbortSignal.timeout(2000) })).ok;
  } catch {
    ollamaUp = false;
  }
  return ollamaUp;
}

export async function writeCopy(p: Scored): Promise<Copy> {
  const copy = await generate(p);
  if (!copy.searchTerm) copy.searchTerm = fallbackSearchTerm(p);
  return copy;
}

async function generate(p: Scored): Promise<Copy> {
  const mode = config.llm.provider;
  const tries: (() => Promise<Copy>)[] = [];
  if ((mode === 'auto' || mode === 'gemini') && config.llm.geminiKey) tries.push(() => viaGemini(p));
  if ((mode === 'auto' || mode === 'ollama') && (await ollamaAvailable())) tries.push(() => viaOllama(p));

  for (const t of tries) {
    try {
      return await t();
    } catch (e) {
      console.warn(`  ⚠ AI เขียนแคปชันไม่สำเร็จ (${(e as Error).message}) — ลองตัวถัดไป`);
    }
  }
  return viaTemplate(p);
}
