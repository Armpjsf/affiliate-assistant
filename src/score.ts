// ให้คะแนนสินค้า: ค่าคอมต่อชิ้น × ความต้องการ (ยอดขาย) × เทรนด์ (ยอดขายโตเร็วแค่ไหน) × คุณภาพ
import { config, type Niche } from './config.ts';
import { daysBetween, today, type History } from './store.ts';
import type { Product, Scored } from './types.ts';

const baht = (n: number) => `฿${n.toLocaleString('th-TH', { maximumFractionDigits: 0 })}`;

function salesPerDay(p: Product, h: History): number | null {
  const snaps = h.snapshots[p.itemId];
  if (!snaps?.length) return null;
  const d = today();
  // ใช้ snapshot เก่าสุดภายใน 7 วัน (เก่ากว่า 1 วัน) เพื่อลดความแกว่ง
  const base = snaps.find((s) => {
    const age = daysBetween(s.d, d);
    return age >= 1 && age <= 7;
  });
  if (!base) return null;
  return Math.max(0, (p.sales - base.sales) / daysBetween(base.d, d));
}

export function scoreProducts(products: Product[], h: History): Scored[] {
  const d = today();
  return products
    .filter((p) => p.rating >= config.minRating && p.sales >= config.minSales && p.affiliateLink)
    .filter((p) => {
      const last = h.suggested[p.itemId];
      return !last || daysBetween(last, d) >= config.cooldownDays;
    })
    .map((p) => {
      const spd = salesPerDay(p, h);
      // เทรนด์ = ยอดขาย 7 วันคิดเป็นกี่ % ของยอดสะสม → ของที่เพิ่งมาแรงจะได้คะแนนสูง
      const trend = spd == null ? 0 : Math.min(1, (spd * 7) / Math.max(p.sales, 50));
      const demand = Math.log10(p.sales + 10);
      const quality = p.rating >= 4.8 ? 1.1 : 1;
      const priceFit = p.price >= 79 && p.price <= 1500 ? 1 : 0.8; // ช่วงราคาที่คนกดซื้อง่าย
      const score = Math.sqrt(Math.max(p.commission, 0.5)) * demand * (1 + 1.5 * trend) * quality * priceFit;

      const reasons = [
        `ค่าคอม ~${baht(p.commission)}/ชิ้น (${(p.commissionRate * 100).toFixed(1)}%)`,
        `ขายแล้ว ${p.sales.toLocaleString('th-TH')} ชิ้น`,
        `⭐ ${p.rating.toFixed(1)}`,
      ];
      if (spd != null && spd > 0) reasons.push(`🔥 ช่วงนี้ขาย ~${Math.round(spd).toLocaleString('th-TH')} ชิ้น/วัน`);
      return { ...p, score: +score.toFixed(3), salesPerDay: spd, reasons };
    })
    .sort((a, b) => b.score - a.score);
}

/** เลือกตามสัดส่วน weight ของแต่ละหมวด; ไม่เลือกร้านเดียวกันซ้ำในวันเดียว */
export function pickMix(scored: Scored[], niches: Niche[], n: number): Scored[] {
  const totalW = niches.reduce((s, x) => s + x.weight, 0) || 1;
  const quota = new Map(niches.map((x) => [x.id, Math.max(1, Math.round((n * x.weight) / totalW))]));
  const shops = new Set<string>();
  const picked: Scored[] = [];

  for (const p of scored) {
    if (picked.length >= n) break;
    if ((quota.get(p.niche) ?? 0) <= 0 || shops.has(p.shopName)) continue;
    picked.push(p);
    shops.add(p.shopName);
    quota.set(p.niche, quota.get(p.niche)! - 1);
  }
  // โควต้าหมวดไหนไม่ครบ เติมด้วยตัวคะแนนสูงที่เหลือ
  for (const p of scored) {
    if (picked.length >= n) break;
    if (!picked.includes(p) && !shops.has(p.shopName)) {
      picked.push(p);
      shops.add(p.shopName);
    }
  }
  return picked;
}
