// /series — เขียนซีรีส์การ์ตูนแนวตั้ง 3 ตอนจบ พร้อม prompt สำหรับ Google Flow (Veo)
// ใช้ตัวละครเดิมประจำช่อง (กัส, มิน, แมวส้ม) เพื่อให้คนดูจำได้ + ไม่ต้องเจนภาพอ้างอิงตัวละครใหม่ทุกวัน
// ตอนละ 3 ฉาก × 8 วิ ≈ 24 วิ ตัวละครพูดบทไทยในคลิปเอง ไม่ใช้ซับ
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { llmJson } from './llm.js';
import { niches } from './trends.js';

const STYLE = 'Simple flat 2D cartoon, clean thick black outlines, soft pastel colors, cozy sitcom style, vertical 9:16 frame';

function loadFixedCharacters() {
  try {
    const p = resolve('config/characters.json');
    if (existsSync(p)) {
      const data = JSON.parse(readFileSync(p, 'utf8'));
      if (Array.isArray(data.characters) && data.characters.length) return data.characters;
    }
  } catch {}
  return [
    {
      id: 'A',
      name: 'กัส',
      name_en: 'Gus',
      role: 'หนุ่มออฟฟิศช่างสงสัย',
      look: 'A cheerful 25-year-old Asian young man with round glasses, neat short black hair, wearing an oversized white short-sleeve buttoned shirt, blue denim jeans. Friendly expressive eyes.',
    },
    {
      id: 'B',
      name: 'มิน',
      name_en: 'Min',
      role: 'สาวฉลาดเพื่อนสนิท',
      look: 'A bright energetic 24-year-old Asian young woman with a short bob haircut, wearing a pastel yellow hoodie and dark trousers. Curious witty expression.',
    },
    {
      id: 'C',
      name: 'ก้อนส้ม',
      name_en: 'Gonsom',
      role: 'แมวส้มตัวกลมจอมกวน',
      look: 'A chubby round orange tabby cat with short stubby legs, big curious golden eyes, and a cute pink nose.',
    },
  ];
}

export const FIXED_CHARACTERS = loadFixedCharacters();

function prompt(idea, product) {
  const charIntro = FIXED_CHARACTERS.map(
    (c) => `- ตัวละคร ID "${c.id}": ชื่อ "${c.name}" (${c.name_en}) บทบาท: ${c.role}`,
  ).join('\n');

  return `คุณเป็นนักเขียนบทซีรีส์การ์ตูนสั้นแนวตั้ง 3 ตอนจบ (TikTok/Reels/Shopee Video) ประจำช่อง
ใช้ตัวละครชุดเดิมประจำช่องเสมอ:
${charIntro}

${idea ? `ไอเดียเรื่องจากเจ้าของเพจ: ${idea}` : 'คิดเรื่องเกี่ยวกับชีวิตประจำวัน ปริศนาชวนขำในบ้าน หรือความป่วนของแมวส้ม'}
${product ? `สินค้าที่ต้องสอดแทรกในตอนที่ 3 (เป็นส่วนหนึ่งของทางออกแบบเป็นธรรมชาติ เนียนๆ ไม่ใช่ขายตรง): ${product.name}${product.description ? `\nรายละเอียดสินค้า: """${product.description.slice(0, 300)}"""` : ''}` : ''}

สูตรโครงเรื่อง 3 ตอน (Narrative Arc):
- EP1: เปิดด้วยเหตุการณ์ประหลาดหรือปัญหาชวนสงสัยใน 2 วินาทีแรก ตัวละครเริ่มสืบหาความจริง จบแบบค้างคา (Cliffhanger) ให้อยากดูต่อ
- EP2: สถานการณ์เข้าใจผิดยิ่งบานปลาย ลองแก้ปัญหาแล้วกลับยิ่งวุ่นวาย วางปมสำคัญ จบตอนที่จุดพีคที่สุด
- EP3: เฉลยหักมุม (Twist) ที่ขำขันหรืออบอุ่นหัวใจ คลี่คลายเรื่องราว${product ? ' และมีสินค้าเป็นตัวช่วยแก้ปัญหาแบบเป็นธรรมชาติ' : ''}
- แต่ละตอนมี 3 ฉาก ฉากละ 8 วินาที (ตัวละครพูดออกเสียงในคลิป บทพูดสั้น ไม่เกิน 10 คำต่อฉาก)

กฎ:
- twist: เฉลยตอนจบที่สมเหตุสมผลแต่เหนือความคาดหมาย
- clues: เบาะแส 2 อย่างที่แอบซ่อนไว้ใน EP1 และ EP2
- scenes[].who: ใช้ id ตัวละครจาก [${FIXED_CHARACTERS.map((c) => c.id).join(', ')}]
- scenes[].speaker: id ตัวละครที่พูดในฉากนี้
- scenes[].place: ภาษาอังกฤษ สถานที่
- scenes[].moment: ภาษาอังกฤษ ท่าทางและสีหน้าตอนเริ่มฉาก
- scenes[].motion: ภาษาอังกฤษ การเคลื่อนไหวสั้นๆ 1 ประโยค
- scenes[].sub: บทพูดภาษาไทยที่ตัวละครพูดออกเสียง สั้นมาก ไม่เกิน 10 คำ (ห้ามคำหยาบ)
- episodes[].caption: แคปชันโพสต์ภาษาไทย 1-2 บรรทัด มี (1/3) (2/3) (3/3 จบ)

ตอบ JSON เท่านั้น:
{"twist":"","clues":["",""],"title":"","logline":"","episodes":[{"ep":1,"title":"","caption":"","scenes":[{"who":["A"],"speaker":"A","place":"","moment":"","motion":"","sub":""}]}]}`;
}

const list = (v) => (Array.isArray(v) ? v : []);
/** ปิดท้ายประโยคด้วยจุดเดียว (กัน "eyes.." ซ้อน) */
const dot = (t) => `${String(t).trim().replace(/[.\s]+$/, '')}.`;

/** รูปตัวละครหลัก (ทำครั้งเดียวในโหมดรูปภาพของ Flow) — ใช้เป็นภาพอ้างอิงทุกฉาก */
export function characterPrompt(c) {
  return `Character reference image. ${STYLE}. ${c.nameEn}: ${dot(c.look)} Full body, front view, standing, friendly neutral expression, plain light background. No text, no letters.`;
}

/** prompt ฉากสำหรับ Video → Ingredients: สไตล์ + หน้าตาชุดเดิม + ฉาก + บทพูดไทยที่ตัวละครพูดออกเสียง */
export function scenePrompt(series, scene) {
  const find = (id) => series.characters.find((c) => c.id === id);
  const cast = list(scene.who)
    .map(find)
    .filter(Boolean)
    .map((c) => `${c.nameEn} is ${dot(c.look)}`)
    .join(' ');
  const speaker = find(scene.speaker) ?? find(list(scene.who)[0]);
  const line = scene.sub ? ` ${speaker?.nameEn ?? 'The character'} says in Thai: "${scene.sub}"` : '';
  return `${STYLE}. ${cast} Use the reference images for every character's exact look. Setting: ${dot(scene.place)} ${dot(scene.moment)} ${dot(scene.motion)}${line} Natural lip sync, light ambient sound, no background music. No subtitles, no on-screen text, no watermark.`;
}

export async function buildSeries(idea = '', product = null) {
  const r = await llmJson(prompt(idea, product));
  const s = r?.data;
  if (!s?.title || list(s.episodes).length < 3) return null;
  s.characters = FIXED_CHARACTERS.map((c) => ({
    id: c.id,
    name: c.name,
    nameEn: c.name_en || c.name,
    role: c.role,
    look: c.look,
  }));
  s.episodes = list(s.episodes)
    .slice(0, 3)
    .map((e, i) => ({
      ep: i + 1,
      title: String(e.title || ''),
      caption: String(e.caption || ''),
      scenes: list(e.scenes)
        .slice(0, 3)
        .map((sc) => ({ who: list(sc.who).map(String), speaker: String(sc.speaker ?? list(sc.who)[0] ?? 'A'), place: String(sc.place || ''), moment: String(sc.moment || ''), motion: String(sc.motion || '').trim(), sub: String(sc.sub || '') })),
    }));
  // ซับ: ใช้ชื่อไทย (AI ชอบหลุดชื่ออังกฤษ) + ตัดคำลงท้ายหยาบที่หลุดกฎ
  for (const e of s.episodes)
    for (const sc of e.scenes) {
      for (const c of s.characters) if (c.nameEn && c.name) sc.sub = sc.sub.split(c.nameEn).join(c.name);
      sc.sub = sc.sub
        .replace(/(อะไร|ไร|ไง|ไหน|เลย|แล้ว|จริง|ด้วย)วะ(?=[\s.!?…]|$)/g, '$1') // "อะไรวะ" → "อะไร" (ไม่แตะคำอย่าง "สวะ")
        .replace(/(เว้ย|โว้ย)(?=[\s.!?…]|$)/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
    }
  s.twist = String(s.twist || '');
  return { series: s, source: r.source };
}
