// /idea — ไอเดียโพสต์เพจที่ "ไม่ใช่โพสต์ขาย" (ทริก / ถามคนดู / ตามฤดูกาล) ให้เพจดูมีคุณค่า ไม่ใช่เพจโฆษณาล้วน
import { llmJson } from './llm.js';
import { bangkokNow, googleTrendsTH, niches, seasonal } from './trends.js';

export const IDEA_TYPES = [
  { key: 'tip', label: '💡 ทริก / ฮาวทู' },
  { key: 'poll', label: '🗳 ถามคนดู / โพล' },
  { key: 'season', label: '🌦 ตามฤดูกาล / กระแส' },
];

function prompt({ now, season, trends, topic }) {
  return `คุณเป็นแอดมินเพจ Facebook ไทย หมวด ${niches.map((n) => n.label).join(' + ')} เขียนโพสต์ที่ "ไม่ใช่โพสต์ขาย" เพื่อให้เพจมีคุณค่า คนอยากติดตาม
วันที่ ${now.d}/${now.m}/${now.y}
ช่วงเวลา: ${season.events.join(' | ')}
คำค้นตามฤดูกาล: ${season.keywords.join(', ') || '-'}
เทรนด์ค้นหา Google ไทยวันนี้: ${trends.map((t) => t.title).join(', ') || 'ไม่มีข้อมูล'}
${topic ? `หัวข้อที่เจ้าของเพจอยากได้: ${topic}` : ''}

เขียน 3 โพสต์ ตามลำดับประเภทนี้:
1. type "tip": ทริก/ฮาวทูใช้ได้จริงในบ้านหรือกับมือถือ/คอม เป็นข้อๆ 3-5 ข้อ
2. type "poll": คำถามชวนคอมเมนต์ ตอบง่าย มีตัวเลือก A/B หรือให้เล่าประสบการณ์สั้นๆ
3. type "season": เชื่อมกับฤดูกาล/เทศกาล/เทรนด์วันนี้ ถ้าเทรนด์ข่าวไม่เกี่ยวกับบ้านหรือแกดเจ็ตให้ใช้ฤดูกาลแทน ห้ามโยงแบบฝืน

กฎ:
- ภาษาไทย เป็นกันเอง อีโมจิพอประมาณ ห้ามขายของตรงๆ ห้ามใส่ลิงก์
- ห้ามข้อมูลผิดหรืออันตราย (ไฟฟ้า สารเคมี สุขภาพ) ถ้าไม่แน่ใจให้เลี่ยงหัวข้อนั้น
- ห้ามอ้างข่าว ประกาศหน่วยงาน วันหยุด หรือตัวเลขสถิติที่ไม่มีอยู่ในข้อมูลข้างบน (เทรนด์ค้นหาบอกแค่ว่าคนค้นคำนั้น ไม่ได้บอกเนื้อข่าว)
- ห้ามชวนกดซื้อ/ใส่ตะกร้า/รอโค้ดลด ในทุกโพสต์ (เป้าหมายคือให้คนอยากติดตามเพจ)
- ห้ามชื่อคน ข่าวร้าย การเมือง การพนัน/หวย
- ห้ามล่อให้กดไลก์/แชร์เพื่อลุ้นรางวัล
- caption: 4-8 บรรทัด พร้อมโพสต์ จบด้วยคำถามชวนคอมเมนต์ 1 ประโยค
- image: ไอเดียรูปประกอบ 1 ประโยค (หาได้ง่าย หรือทำใน Canva)
- product: คำค้นสินค้า 1 อย่าง (1-3 คำ) ที่ต่อยอดขายได้ในโพสต์ถัดไป (เช่นทริกจัดตู้เย็น → "กล่องเก็บอาหาร") หรือ "" ถ้าไม่มี
- hashtags: 3-4 อัน ไม่มี #

ตอบ JSON เท่านั้น: {"posts":[{"type":"tip","title":"","caption":"","image":"","product":"","hashtags":[]}]}`;
}

function fallback({ season }) {
  const kw = season.keywords[0] || 'ของใช้ในบ้าน';
  return [
    {
      type: 'tip',
      title: 'ทริกจัดบ้านให้ดูโล่ง',
      caption: '🏠 3 ทริกทำบ้านให้ดูโล่งขึ้นทันที\n1. ของที่ไม่ได้ใช้ 1 ปี แยกใส่กล่องบริจาค\n2. ของชิ้นเล็กรวมไว้ในกล่องเดียวกัน\n3. ใช้พื้นที่แนวตั้ง ติดชั้นหรือตะขอ\n\nบ้านใครมีมุมไหนรกที่สุด เล่าให้ฟังหน่อย 👇',
      image: 'รูปมุมห้องก่อน/หลังจัด',
      product: 'กล่องเก็บของ',
      hashtags: ['จัดบ้าน', 'บ้านน่าอยู่', 'ทริกบ้าน'],
    },
    {
      type: 'poll',
      title: 'หูฟังแบบไหนดีกว่า',
      caption: '🎧 ทีมไหนกันบ้าง\nA. หูฟังไร้สายเม็ดเล็ก พกง่าย\nB. หูฟังครอบหู เสียงเต็ม ใส่สบาย\n\nคอมเมนต์ A หรือ B พร้อมเหตุผลหน่อย 👇',
      image: 'รูปหูฟัง 2 แบบวางคู่กัน',
      product: 'หูฟังบลูทูธ',
      hashtags: ['แกดเจ็ต', 'หูฟัง', 'ไอที'],
    },
    {
      type: 'season',
      title: `ช่วงนี้ต้องมี: ${kw}`,
      caption: `🌦 ${season.events[0] || 'ช่วงนี้'}\nของที่ช่วยให้ชีวิตง่ายขึ้นช่วงนี้คือ "${kw}"\nใครใช้อยู่แล้วบ้าง ช่วยได้จริงไหม 👇`,
      image: `รูป ${kw} ตอนใช้งาน`,
      product: kw,
      hashtags: ['ของมันต้องมี', 'ชีวิตง่ายขึ้น'],
    },
  ];
}

export async function buildIdeas(topic = '') {
  const now = bangkokNow();
  const season = seasonal(now);
  const trends = await googleTrendsTH(15);
  const ctx = { now, season, trends, topic };

  const r = await llmJson(prompt(ctx));
  const raw = Array.isArray(r?.data?.posts) ? r.data.posts : [];
  const posts = raw
    .filter((p) => p && p.caption)
    .slice(0, 3)
    .map((p, i) => ({
      type: IDEA_TYPES.some((t) => t.key === p.type) ? p.type : IDEA_TYPES[i]?.key ?? 'tip',
      title: String(p.title || ''),
      caption: String(p.caption),
      image: String(p.image || ''),
      product: String(p.product || '').split(/[,،/|]/)[0].trim(), // ใช้คำค้นแรกคำเดียว
      hashtags: (Array.isArray(p.hashtags) ? p.hashtags : []).map((t) => String(t).replace(/^#/, '').replace(/\s+/g, '')).filter(Boolean),
    }));
  return { posts: posts.length ? posts : fallback(ctx), source: posts.length ? r.source : 'template' };
}

