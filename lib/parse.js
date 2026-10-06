// แยก "ข้อความแชร์" จากแอป Shopee / TikTok → รายการสินค้า {platform, url, name, price}
// รองรับหลายลิงก์ในข้อความเดียว: ข้อความก่อนแต่ละลิงก์ = ชื่อ/ราคาของลิงก์นั้น

const URL_RE = /https?:\/\/[^\s<>"']+/gi;

export function platformOf(url) {
  const host = (() => {
    try {
      return new URL(url).hostname.toLowerCase();
    } catch {
      return '';
    }
  })();
  if (/(^|\.)(shopee\.co\.th|shp\.ee|shope\.ee)$/.test(host)) return 'shopee';
  if (/(^|\.)tiktok\.com$/.test(host)) return 'tiktok';
  return null;
}

function extractPrice(text) {
  const m = text.match(/(?:฿|THB)\s?([\d,]+(?:\.\d+)?)/i) || text.match(/([\d,]+(?:\.\d+)?)\s?(?:บาท|฿)/);
  return m ? Number(m[1].replace(/,/g, '')) : null;
}

// ตัดคำโฆษณาที่แอปเติมมาให้ตอนแชร์ เหลือแต่ชื่อสินค้า
function cleanName(text) {
  let s = text
    .replace(/(?:฿|THB)\s?[\d,]+(?:\.\d+)?(?:\s?-\s?(?:฿|THB)?\s?[\d,]+(?:\.\d+)?)?/gi, ' ')
    .replace(/[\d,]+(?:\.\d+)?\s?บาท/g, ' ')
    .replace(/check out|get it on shopee now!?|buy it on shopee|on shopee|shopee!?/gi, ' ')
    .replace(/ดูสินค้านี้ใน|สินค้านี้ใน|ดูสินค้า|สินค้านี้|เช็ค|ในราคา|ราคาเพียง|ราคา|ซื้อเลยที่|ซื้อได้เลยที่|ช้อปเลยที่|ได้เลย!?/g, ' ')
    .replace(/tiktok shop|tiktok/gi, ' ');
  // "…ใน TikTok Shop: ชื่อสินค้า" → เอาส่วนหลัง ":" ตัวสุดท้าย
  const afterColon = s.split(':').pop()?.trim();
  if (afterColon && afterColon.length >= 4) s = afterColon;
  for (let i = 0; i < 3; i++) {
    s = s
      .replace(/[\s|:!,.\-–]+$/g, '')
      .replace(/^[\s|:!,.\-–]+/g, '')
      .replace(/\s+(?:for|ที่|ใน)$/i, '');
  }
  return s.replace(/\s{2,}/g, ' ').trim();
}

/** ชื่อสินค้าจากลิงก์ยาวของ Shopee: shopee.co.th/ชื่อ-สินค้า-i.<shop>.<item> */
export function nameFromShopeeUrl(url) {
  try {
    const u = new URL(url);
    const slug = decodeURIComponent(u.pathname.split('/').filter(Boolean)[0] ?? '');
    const m = slug.match(/^(.*)-i\.\d+\.\d+$/);
    return m ? m[1].replace(/-+/g, ' ').trim() : '';
  } catch {
    return '';
  }
}

/** ตามลิงก์ย่อ (s.shopee.co.th / shp.ee) ไปหาลิงก์ยาว — อ่านแค่ header Location ไม่โหลดหน้าเว็บ */
export async function resolveUrl(url, hops = 4) {
  let cur = url;
  for (let i = 0; i < hops; i++) {
    try {
      const res = await fetch(cur, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(6000) });
      const loc = res.headers.get('location');
      if (!loc || res.status < 300 || res.status >= 400) break;
      cur = new URL(loc, cur).toString();
    } catch {
      break;
    }
  }
  return cur;
}

export function parseShared(text) {
  const items = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    const url = m[0].replace(/[),.]+$/, '');
    const platform = platformOf(url);
    const before = text.slice(last, m.index);
    last = m.index + m[0].length;
    if (!platform) continue;
    items.push({ platform, url, name: cleanName(before), price: extractPrice(before) });
  }
  // ข้อความหลังลิงก์สุดท้าย (บางแอปใส่ลิงก์ไว้ก่อนชื่อ)
  const tail = text.slice(last);
  if (items.length === 1 && !items[0].name && tail.trim()) {
    items[0].name = cleanName(tail);
    items[0].price ??= extractPrice(tail);
  }
  return items;
}

const decodeEntities = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

/** อ่านข้อมูลพรีวิว (og:title/og:image/og:description) แบบเดียวกับที่ Telegram ทำตอนโชว์ตัวอย่างลิงก์ */
export async function fetchPreview(url) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'TelegramBot (like TwitterBot)' },
      signal: AbortSignal.timeout(8000),
    });
    const html = (await res.text()).slice(0, 200_000);
    const meta = (p) => {
      const m =
        html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]*content=["']([^"']*)["']`, 'i')) ||
        html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${p}["']`, 'i'));
      return m ? decodeEntities(m[1]).trim() : '';
    };
    const title = meta('og:title').replace(/\s*\|\s*(Shopee Thailand|Shopee|TikTok Shop|TikTok)\s*$/i, '');
    return { title, image: meta('og:image'), description: meta('og:description').slice(0, 800) };
  } catch {
    return { title: '', image: '', description: '' };
  }
}

/** เติมชื่อ/รูป/รายละเอียดจากหน้าพรีวิวของลิงก์ — ชื่อที่ผู้ใช้พิมพ์เองมาก่อนเสมอ */
export async function enrich(item) {
  const pv = await fetchPreview(item.url);
  let name = item.name && item.name.length >= 4 ? item.name : pv.title;
  if (!name && item.platform === 'shopee') name = nameFromShopeeUrl(await resolveUrl(item.url));
  return { ...item, name: name || '', image: pv.image, description: pv.description };
}
