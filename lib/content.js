// เขียนคอนเทนต์จากสินค้าที่ผู้ใช้เลือกเอง — เน้นคลิป Shopee Video / Reels ที่ทำด้วย Meta AI จากรูปสินค้าจริง
// ได้: prompt "Animate…" 3 แบบ (เลือกทำ 1 คลิป) + แนวเพลง + ตัวหนังสือบนจอ + แคปชันคลิป + โพสต์ FB/LINE
import { llmJson } from './llm.js';

function prompt(item, note) {
  return `คุณเป็นครีเอเตอร์คลิปสั้นรีวิวสินค้าไทย (TikTok / Shopee Video / Reels) สายจริงใจ ไม่โอเวอร์
คลิปสร้างด้วย Meta AI ความยาวคลิปเพียง 5–7 วินาทีเท่านั้น! บทพากย์ต้องสั้นกระชับมาก พูดจบได้ใน 4–5 วินาที

สินค้า: ${item.name}
${item.price ? `ราคา: ฿${item.price}` : 'ราคา: ไม่ทราบ (ห้ามเดาราคา)'}
ขายบน: ${item.platform === 'shopee' ? 'Shopee' : 'TikTok Shop'}
${item.description ? `รายละเอียดจากร้าน:\n"""${item.description}"""` : ''}
${note ? `คำแนะนำเพิ่มจากเจ้าของเพจ: ${note}` : ''}

กฎ:
- ห้ามแต่งสรรพคุณ/สเปก/ตัวเลขที่ไม่มีในชื่อหรือรายละเอียดสินค้า ห้ามบอกว่า "ถูกที่สุด" "ของแท้ 100%" "รักษา/ลด…" เชิงสุขภาพ
- ห้ามพูดเหมือนเคยใช้เอง ให้เล่าแบบ "ของชิ้นนี้…" หรือ "คนชอบใช้ตัวนี้เพราะ…" แทน
- clip.voiceover: บทพากย์สำหรับคลิป 5–7 วินาที สั้นมาก ไม่เกิน 15 คำภาษาไทย (พูดจบใน 4-5 วินาที แน่นอน ไม่โดนคลิปตัด) สูตร: [จุดเด่น 1 ประโยค] + [พิกัดกดตะกร้าล่างซ้ายเลย]
- hook: ประโยคเปิดภาษาไทย ไม่เกิน 8 คำ
- clip.title: ชื่อคลิปไทย ไม่เกิน 50 ตัวอักษร
- clip.caption: แคปชันใต้คลิป TikTok/Shopee สั้น ไม่เกิน 120 ตัวอักษร
- clip.overlays: ตัวหนังสือบนจอภาษาไทย 2 อัน อันละไม่เกิน 4 คำ (สำหรับคลิป 5–7 วิ)
- clip.music: แนวเพลงประกอบ 1 วลี (เช่น "ชิลๆ อบอุ่น", "บีทสนุกทันสมัย")
- clip.shots: 3 ช็อตสำหรับ Meta AI ทำวิดีโอ (prompt ภาษาอังกฤษ ขึ้นต้นด้วย "Animate" 1-2 ประโยค)
- caption: ข้อความโพสต์ Facebook/LINE ไทย 3-5 บรรทัด สวยงาม ชี้จุดเด่น 3 ข้อ + เว้นวรรคให้น่าอ่าน (ไม่ต้องใส่ลิงก์)
- imagePrompts: 3 ไอเดีย prompt ภาษาอังกฤษสำหรับเจนรูปสินค้าใหม่ (เลี่ยงลิขสิทธิ์รูปต้นฉบับ)
  * lifestyle: รูปคนกำลังใช้งานสินค้าในชีวิตจริง แสงธรรมชาติ ไม่เห็นหน้าชัดเจน (Candid/Lifestyle)
  * aesthetic: รูปสินค้าเดี่ยวจัดวางบนโต๊ะไม้หรือสตูดิโอมินิมอล แสงสวย คลีนตา (Minimal Studio)
  * review: รูปแนวรีวิวป้ายยา 4 ช่อง หรือ ก่อน-หลังใช้งาน (Problem vs Solution)
- searchTerm: คำค้น 2-4 คำ
- hashtags: 4-6 อัน ไม่มีเครื่องหมาย #

ตอบเป็น JSON เท่านั้น:
{"hook":"","clip":{"title":"","caption":"","voiceover":"","overlays":[],"music":"","shots":[{"prompt":""}]},"imagePrompts":{"lifestyle":"","aesthetic":"","review":""},"caption":"","hashtags":[],"searchTerm":""}`;
}

// AI บางทีตอบข้อความเป็น object เช่น {scene, visual, say} → รวมเป็นข้อความบรรทัดเดียว
export function sceneText(x) {
  if (x == null) return '';
  if (typeof x !== 'object') return String(x);
  const v = Object.values(x).filter((y) => typeof y !== 'number').map(sceneText).filter(Boolean);
  return v.join(' — ');
}

// ล็อกหน้าตาสินค้าให้เหมือนรูปจริง — Meta AI ทำเพลงเองได้ ไม่ต้องสั่งปิดเสียง
const SHOT_SUFFIX = 'Keep the product exactly as in the photo (shape, color, logo, text). Vertical 9:16, realistic, smooth motion, no text, no watermark.';

/** prompt ของ Meta AI ต้องขึ้นต้นด้วย "Animate" + ต่อท้ายล็อกหน้าตาสินค้า */
function ensureSuffix(p) {
  let out = p.trim().replace(/\s*no dialogue, no music\.?/i, '');
  if (!/^animate\b/i.test(out)) out = `Animate this photo: ${out}`;
  return /keep the product exactly/i.test(out) ? out : `${out} ${SHOT_SUFFIX}`;
}

/** รวม 3 ช็อตเป็น prompt เดียว ให้ Meta AI ทำคลิปเดียวที่มี 3 ช็อตต่อกัน (โชว์สินค้า → ใช้งานจริง → บรรยากาศ) */
export function combinedPrompt(shots) {
  const core = shots
    .slice(0, 3)
    .map((s) =>
      s
        .replace(/^animate\b\s*(this\b[^,.:]*?\bphoto\b\s*(with\b|:)?\s*)?/i, '')
        .replace(/\s*keep the product exactly[\s\S]*$/i, '')
        .trim()
        .replace(/\.$/, ''),
    )
    .filter(Boolean)
    .map((s, i) => `Shot ${i + 1}: ${s.charAt(0).toUpperCase()}${s.slice(1)}.`);
  return [
    `Animate this product photo into one smooth vertical video with ${core.length} shots and natural transitions.`,
    ...core,
    'Keep the product exactly as in the photo (shape, color, logo, text) in every shot. Vertical 9:16, realistic, smooth motion, no text, no watermark.',
  ].join(' ');
}

function fallbackSearchTerm(name) {
  return name.split(/\s+/).slice(0, 4).join(' ').slice(0, 40);
}

function template(item) {
  const name = item.name || 'สินค้าตัวนี้';
  const short = name.length > 50 ? `${name.slice(0, 50)}…` : name;
  return {
    hook: 'ไอเทมที่ต้องมีติดบ้าน',
    caption: `✨ ${short}${item.price ? `\n💰 ราคาประมาณ ฿${item.price.toLocaleString('th-TH')}` : ''}\n• ใช้งานง่าย สะดวกสบาย\n• คนซื้อรีวิวดี คุ้มราคา\n👇 ดูรีวิวจากคนใช้จริง/ราคาล่าสุดที่ลิงก์`,
    hashtags: ['ของมันต้องมี', 'รีวิวของใช้', item.platform === 'shopee' ? 'shopee' : 'tiktokshop'],
    searchTerm: fallbackSearchTerm(name),
    clip: {
      title: short.slice(0, 50),
      caption: `${short.slice(0, 60)} ใครสนใจกดดูที่ตะกร้าได้เลย`,
      voiceover: `${short.slice(0, 30)} ใช้งานสะดวกมาก พิกัดกดดูที่ตะกร้าเลย`,
      overlays: ['ไอเทมต้องมี', 'พิกัดในตะกร้า 👇'],
      music: 'ชิลๆ อบอุ่น',
      shots: [
        'Animate a slow cinematic push-in on the product placed in a clean, cozy real-life setting that matches how it is used.',
        'Animate a hand naturally picking up and using the product in a realistic home setting, face not visible.',
        'Animate the product in a bright everyday scene with soft sunlight and gentle background movement.',
      ].map(ensureSuffix),
    },
    imagePrompts: {
      lifestyle: `Realistic candid photo of a person naturally using ${short} in a bright modern home setting, warm sunlight, authentic customer review vibe, no text, 4k`,
      aesthetic: `Clean minimalist aesthetic product photography of ${short} placed on a light oak wooden table, soft morning light, cozy home background, elegant composition`,
      review: `4-grid infographic style review collage for ${short}, showing problem vs solution and product in action, modern clean layout, warm pastel aesthetic`,
    },
    source: 'template',
  };
}

export async function writeContent(item, note = '') {
  const r = await llmJson(prompt(item, note));
  const o = r?.data;
  if (!o?.hook || !o?.clip) return template(item);
  const tpl = template(item);
  const list = (v) => (Array.isArray(v) ? v : []).map(sceneText).map((s) => s.trim()).filter(Boolean);
  const shots = list((o.clip.shots ?? []).map((s) => (typeof s === 'object' && s ? s.prompt ?? s : s))).map(ensureSuffix);
  return {
    hook: String(o.hook),
    caption: String(o.caption || tpl.caption),
    hashtags: (o.hashtags ?? []).map((t) => String(t).replace(/^#/, '').replace(/\s+/g, '')).filter(Boolean),
    searchTerm: String(o.searchTerm || '').trim() || fallbackSearchTerm(item.name),
    clip: {
      title: String(o.clip.title || tpl.clip.title).slice(0, 60),
      caption: String(o.clip.caption || tpl.clip.caption),
      voiceover: String(o.clip.voiceover || tpl.clip.voiceover),
      overlays: list(o.clip.overlays).length ? list(o.clip.overlays).slice(0, 2) : tpl.clip.overlays,
      music: String(o.clip.music || tpl.clip.music),
      shots: shots.length ? shots : tpl.clip.shots,
    },
    imagePrompts: {
      lifestyle: String(o.imagePrompts?.lifestyle || tpl.imagePrompts.lifestyle),
      aesthetic: String(o.imagePrompts?.aesthetic || tpl.imagePrompts.aesthetic),
      review: String(o.imagePrompts?.review || tpl.imagePrompts.review),
    },
    source: r.source,
  };
}
