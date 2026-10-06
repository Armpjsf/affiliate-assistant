// รันวันละครั้ง: ค้นสินค้า → คัดตามเทรนด์/ค่าคอม → เขียนแคปชัน → ส่ง Telegram + เก็บไฟล์สรุปใน output/
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { config, loadNiches, ROOT } from './config.ts';
import { writeCopy } from './caption.ts';
import { sampleProducts } from './sample.ts';
import { pickMix, scoreProducts } from './score.ts';
import { fetchCandidates, searchProducts } from './shopee.ts';
import { loadHistory, saveHistory, today } from './store.ts';
import { basketSteps, postText, sendDaily, telegramEnabled } from './telegram.ts';
import type { Pick } from './types.ts';

const args = new Set(process.argv.slice(2));

async function check() {
  if (!config.shopee.appId || !config.shopee.secret) {
    console.log('❌ ยังไม่ได้ใส่ SHOPEE_APP_ID / SHOPEE_SECRET ใน .env');
    return;
  }
  const nodes = await searchProducts('หูฟังบลูทูธ', 2, 3);
  console.log(`✅ Shopee API ใช้ได้ — ได้สินค้า ${nodes.length} รายการ`);
  for (const n of nodes) console.log(`   • ${n.productName.slice(0, 50)} | ฿${n.price} | คอม ${n.commissionRate} | ${n.offerLink}`);
}

function markdown(picks: Pick[], sample: boolean) {
  const lines = [`# คัดสินค้าประจำวัน ${today()}${sample ? ' (ตัวอย่าง — ข้อมูลสมมติ)' : ''}`, ''];
  for (const [i, p] of picks.entries()) {
    lines.push(
      `## ${i + 1}. ${p.name}`,
      '',
      `- ${p.reasons.join(' · ')}`,
      `- หมวด: ${p.niche} (คีย์เวิร์ด "${p.keyword}") · คะแนน ${p.score} · แคปชันโดย ${p.copy.source}`,
      '',
      '**โพสต์ Facebook**',
      '```',
      postText(p),
      '```',
      '',
      '**เอาเข้าตะกร้า — Shopee**',
      ...basketSteps(p).shopee.map((s) => `- [ ] ${s}`),
      '',
      '**เอาเข้าตะกร้า — TikTok Shop**',
      ...basketSteps(p).tiktok.map((s) => `- [ ] ${s}`),
      '',
      `**ไอเดียคลิป TikTok** (ใช้คลิปเดียวกันลง Shopee Video / Reels ได้) — ${p.copy.tiktok.hook}`,
      ...p.copy.tiktok.script.map((s) => `- ${s}`),
      `- CTA: ${p.copy.tiktok.cta}`,
      '',
    );
  }
  return lines.join('\n');
}

async function main() {
  if (args.has('--check')) return check();

  const sample = args.has('--sample') || !config.shopee.appId;
  if (sample && !args.has('--sample')) console.log('ℹ ยังไม่มี Shopee API key → รันโหมดตัวอย่าง (ข้อมูลสมมติ)');

  const niches = loadNiches();
  const history = sample ? { snapshots: {}, suggested: {} } : loadHistory();

  console.log('🔎 ค้นสินค้า…');
  const products = sample ? sampleProducts() : await fetchCandidates(niches);
  console.log(`   ได้ ${products.length} รายการ`);

  const scored = scoreProducts(products, history);
  const chosen = pickMix(scored, niches, config.picks);
  console.log(`🏆 ผ่านเกณฑ์ ${scored.length} → เลือก ${chosen.length}`);

  const picks: Pick[] = [];
  for (const p of chosen) {
    console.log(`✍  เขียนแคปชัน: ${p.name.slice(0, 50)}`);
    picks.push({ ...p, copy: await writeCopy(p) });
  }

  const outDir = path.join(ROOT, 'output');
  mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, `${today()}${sample ? '-sample' : ''}.md`);
  writeFileSync(outFile, markdown(picks, sample));
  console.log(`📄 บันทึก ${path.relative(ROOT, outFile)}`);

  if (!sample) saveHistory(history, products, picks.map((p) => p.itemId));

  if (telegramEnabled() && picks.length) {
    const header = `🛍 <b>สินค้าแนะนำวันนี้ ${today()}</b>${sample ? ' (ตัวอย่าง)' : ''}\nคัดจาก ${products.length} รายการ · ${picks.length} ตัว\nก๊อปโพสต์ไปลงเพจได้เลย — แนะนำโพสต์ช่วง 12:00 และ 20:00`;
    await sendDaily(picks, header);
    console.log('📨 ส่ง Telegram แล้ว');
  } else if (!telegramEnabled()) {
    console.log('ℹ ยังไม่ได้ตั้ง Telegram — ดูผลในไฟล์ output แทน');
  }
}

main().catch((e) => {
  console.error('❌', (e as Error).message);
  process.exit(1);
});
