// สรุปเช้า: "วันนี้ควรหาสินค้าอะไร" จาก Google Trends ไทย + เทศกาล/ฤดูกาล + หมวดที่ถนัด
import { createRequire } from 'node:module';
import { llmJson } from './llm.js';

const require = createRequire(import.meta.url);
export const { niches } = require('../config/niches.json');

export function bangkokNow() {
  const d = new Date(Date.now() + 7 * 3600_000); // อ่านค่าแบบ UTC = เวลาไทย
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), dow: d.getUTCDay(), date: d };
}

/** เทศกาลช้อปปิ้ง + ฤดูกาลของไทย → คีย์เวิร์ดที่คนมักค้นช่วงนี้ */
export function seasonal({ m, d }) {
  const events = [];
  const keywords = [];
  const lastDay = new Date(Date.UTC(2000, m, 0)).getUTCDate();
  const nextDouble = d < m ? `${m}.${m}` : m < 12 ? `${m + 1}.${m + 1}` : '1.1';

  if (d === m) events.push(`วันนี้ ${m}.${m} แคมเปญใหญ่ ค่าคอม/โค้ดเยอะ — โพสต์เช้า+เที่ยง+ค่ำ`);
  else if (m - d > 0 && m - d <= 3) events.push(`อีก ${m - d} วันถึง ${m}.${m} — เตรียมคลิป/โพสต์ล่วงหน้า`);
  else events.push(`แคมเปญใหญ่ถัดไป: ${nextDouble}`);
  if (d === 15) events.push('Mid-month sale (15)');
  if (d >= 25 || d === 1) events.push(`ช่วงเงินเดือนออก (${d >= 25 ? `ถึงสิ้นเดือน ${lastDay}` : 'วันที่ 1'}) — คนกล้าซื้อของราคาสูงขึ้น`);

  if (m >= 5 && m <= 10) keywords.push('ที่ดูดความชื้น', 'ราวตากผ้าในบ้าน', 'ร่มพับ', 'รองเท้ากันน้ำ');
  if (m >= 3 && m <= 5) keywords.push('พัดลมพกพา', 'พัดลมไอเย็น', 'กระติกเก็บความเย็น');
  if (m === 11 || m === 12 || m <= 2) keywords.push('ผ้าห่ม', 'ของขวัญปีใหม่', 'ไฟประดับ');
  if (m === 4 || m === 5) keywords.push('อุปกรณ์การเรียน', 'กระเป๋านักเรียน');
  if (m === 8) keywords.push('ของขวัญวันแม่');
  if (m === 2) keywords.push('ของขวัญวาเลนไทน์');
  return { events, keywords };
}

export async function googleTrendsTH(limit = 25) {
  try {
    const res = await fetch('https://trends.google.com/trending/rss?geo=TH', { signal: AbortSignal.timeout(8000) });
    const xml = await res.text();
    return [...xml.matchAll(/<item>[\s\S]*?<title>([^<]+)<\/title>[\s\S]*?<ht:approx_traffic>([^<]+)<\/ht:approx_traffic>/g)]
      .slice(0, limit)
      .map((m) => ({ title: m[1].trim(), traffic: m[2].trim() }));
  } catch {
    return [];
  }
}

export const shopeeSearch = (kw) => `https://shopee.co.th/search?keyword=${encodeURIComponent(kw)}&sortBy=sales`;
export const tiktokSearch = (kw) => `https://www.tiktok.com/search?q=${encodeURIComponent(kw)}`;

/** หมุนคีย์เวิร์ดหมวดถนัดทุกวัน ไม่ให้เจอซ้ำติดกัน */
function rotate(list, n, seed) {
  return Array.from({ length: Math.min(n, list.length) }, (_, i) => list[(seed * n + i) % list.length]);
}

export async function buildBrief() {
  const now = bangkokNow();
  const seed = Math.floor(now.date.getTime() / 86_400_000);
  const season = seasonal(now);
  const trends = await googleTrendsTH();

  const base = [
    ...niches.flatMap((n) => rotate(n.keywords, 2, seed).map((keyword) => ({ keyword, niche: n.label, why: 'หมวดถนัด — หมุนเวียนรายวัน' }))),
    ...rotate(season.keywords, 2, seed).map((keyword) => ({ keyword, niche: 'ตามฤดูกาล', why: 'คนค้นเยอะช่วงนี้' })),
  ];

  let picks = base;
  let source = 'template';
  const r = await llmJson(`คุณเป็นนักวิเคราะห์สินค้าขายดีสำหรับนายหน้า Shopee/TikTok ในไทย
วันที่ ${now.d}/${now.m}/${now.y}
เทศกาล/ช่วงเวลา: ${season.events.join(' | ')}
หมวดที่เจ้าของเพจถนัด: ${niches.map((n) => `${n.label} (เช่น ${n.keywords.slice(0, 5).join(', ')})`).join(' ; ')}
คีย์เวิร์ดตามฤดูกาล: ${season.keywords.join(', ') || '-'}
เทรนด์ค้นหา Google ไทยวันนี้: ${trends.map((t) => `${t.title} (${t.traffic})`).join(', ') || 'ไม่มีข้อมูล'}

เลือก "คำค้นสินค้า" 6 คำ ที่ควรไปหาของขายใน Shopee วันนี้:
- อย่างน้อย 4 คำอยู่ในหมวดที่ถนัด
- ถ้าเทรนด์ข่าววันนี้เชื่อมกับสินค้าได้จริง (เช่น ฝนตกหนัก→ที่ดูดความชื้น, แข่งบอล→จอ/ลำโพง) ใส่ได้ 1-2 คำ แต่ห้ามโยงแบบฝืน และห้ามใช้ชื่อคน/ข่าวร้าย/การเมือง
- คำค้นต้องเป็นชื่อประเภทสินค้าที่คนพิมพ์ค้นจริง 1-3 คำ ไม่ใช่ประโยค
- เหตุผลสั้นๆ ไม่เกิน 15 คำ

ตอบ JSON เท่านั้น: {"picks":[{"keyword":"","niche":"","why":""}],"tip":"คำแนะนำสั้น 1 ประโยคสำหรับวันนี้"}`);
  if (Array.isArray(r?.data?.picks) && r.data.picks.length) {
    picks = r.data.picks.slice(0, 6).map((p) => ({ keyword: String(p.keyword), niche: String(p.niche || ''), why: String(p.why || '') }));
    source = r.source;
  }
  return { now, season, trends, picks, tip: r?.data?.tip ? String(r.data.tip) : '', source };
}
