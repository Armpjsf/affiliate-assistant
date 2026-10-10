// สร้างคลิปซีรีส์การ์ตูนทีละตอนด้วย ComfyUI + LTX-Video ในเครื่อง (ต้องเปิด ComfyUI ไว้ที่ 127.0.0.1:8188 ก่อน)
// ใช้: node scripts/series-render.js series/fridge-ghost/series.json --ep 1 [--shots 1,2,3] [--variant 2]
// ผลลัพธ์: คลิปช็อตละไฟล์ใน ComfyUI\output\series\<ชื่อโฟลเดอร์>\ + ไฟล์ซับ .srt + บทพากย์ .txt ข้างไฟล์ series.json
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const COMFY = process.env.COMFY_URL || 'http://127.0.0.1:8188';
const CKPT = 'ltxv-2b-0.9.8-distilled-fp8.safetensors';
const T5 = 't5xxl_fp8_e4m3fn_scaled.safetensors';

const args = process.argv.slice(2);
const file = args.find((a) => a.endsWith('.json'));
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : d;
};
if (!file) {
  console.error('ใช้: node scripts/series-render.js <series.json> --ep 1 [--shots 1,2] [--variant 2]');
  process.exit(1);
}

const series = JSON.parse(readFileSync(file, 'utf8'));
const slug = path.basename(path.dirname(path.resolve(file)));
const epNo = Number(opt('ep', 1));
const variant = Number(opt('variant', 1)); // เปลี่ยนเลขนี้ = สุ่มใหม่ทั้งตอน ถ้าช็อตไหนไม่ถูกใจ
const ep = series.episodes.find((e) => e.ep === epNo);
if (!ep) throw new Error(`ไม่มีตอนที่ ${epNo}`);
const only = opt('shots', '')
  .split(',')
  .map(Number)
  .filter(Boolean);
const { fps, frames, width, height, shotSeconds } = series.format;

/** prompt ต่อช็อต: สไตล์ + คำบรรยายตัวละครแบบเดิมทุกครั้ง (ช่วยให้หน้าตาคงที่) + ฉาก + การกระทำ */
function shotPrompt(s) {
  const cast = s.who.map((c) => `${c} is ${series.characters[c]}.`).join(' ');
  return `${series.style}. ${cast} Setting: ${series.places[s.place]}. ${s.action}.`;
}

function workflow(prompt, seed, prefix) {
  return {
    1: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: CKPT } },
    2: { class_type: 'CLIPLoader', inputs: { clip_name: T5, type: 'ltxv' } },
    3: { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: prompt } },
    4: { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: series.negative } },
    5: { class_type: 'EmptyLTXVLatentVideo', inputs: { width, height, length: frames, batch_size: 1 } },
    7: { class_type: 'LTXVConditioning', inputs: { positive: ['3', 0], negative: ['4', 0], frame_rate: fps } },
    8: { class_type: 'KSamplerSelect', inputs: { sampler_name: 'euler' } },
    9: { class_type: 'LTXVScheduler', inputs: { steps: 8, max_shift: 2.05, base_shift: 0.95, stretch: true, terminal: 0.1, latent: ['5', 0] } },
    10: { class_type: 'RandomNoise', inputs: { noise_seed: seed } },
    11: { class_type: 'CFGGuider', inputs: { model: ['1', 0], positive: ['7', 0], negative: ['7', 1], cfg: 1.0 } },
    12: { class_type: 'SamplerCustomAdvanced', inputs: { noise: ['10', 0], guider: ['11', 0], sampler: ['8', 0], sigmas: ['9', 0], latent_image: ['5', 0] } },
    13: { class_type: 'VAEDecode', inputs: { samples: ['12', 0], vae: ['1', 2] } },
    14: { class_type: 'CreateVideo', inputs: { images: ['13', 0], fps } },
    15: { class_type: 'SaveVideo', inputs: { video: ['14', 0], filename_prefix: prefix, format: 'auto', 'format.codec': 'auto' } },
  };
}

async function render(prompt, seed, prefix) {
  const res = await fetch(`${COMFY}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: workflow(prompt, seed, prefix) }),
  });
  const j = await res.json();
  if (!j.prompt_id) throw new Error(`ComfyUI ไม่รับงาน: ${JSON.stringify(j).slice(0, 300)}`);
  for (;;) {
    await new Promise((r) => setTimeout(r, 3000));
    const h = (await (await fetch(`${COMFY}/history/${j.prompt_id}`)).json())[j.prompt_id];
    if (!h?.status?.completed && h?.status?.status_str !== 'error') continue;
    if (h.status.status_str !== 'success') throw new Error(`สร้างไม่สำเร็จ: ${JSON.stringify(h.status).slice(0, 300)}`);
    return Object.values(h.outputs)[0]?.images?.[0]?.filename;
  }
}

const ts = (sec) => {
  const ms = Math.round(sec * 1000);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};

// ซับ + บทพากย์ทั้งตอน (ช็อตละ shotSeconds วินาที) — เอาไปใส่ใน CapCut
const outDir = path.join(path.dirname(path.resolve(file)), 'out');
mkdirSync(outDir, { recursive: true });
const srt = ep.shots
  .map((s, i) => (s.sub ? `${i + 1}\n${ts(i * shotSeconds + 0.2)} --> ${ts((i + 1) * shotSeconds - 0.2)}\n${s.sub.replace(' | ', '\n')}\n` : ''))
  .filter(Boolean)
  .join('\n');
writeFileSync(path.join(outDir, `ep${epNo}.srt`), srt);
writeFileSync(
  path.join(outDir, `ep${epNo}_voiceover.txt`),
  ep.shots.map((s, i) => `ช็อต ${i + 1} (${i * shotSeconds}-${(i + 1) * shotSeconds} วิ): ${s.vo || '(ไม่มีเสียงพูด)'}`).join('\n'),
);

console.log(`🎬 ${series.title} EP${epNo} "${ep.title}" — ${ep.shots.length} ช็อต (variant ${variant})`);
const t0 = Date.now();
for (const [i, s] of ep.shots.entries()) {
  const n = i + 1;
  if (only.length && !only.includes(n)) continue;
  const seed = 1000 * variant + epNo * 100 + n;
  const prefix = `series/${slug}/ep${epNo}_s${String(n).padStart(2, '0')}`;
  const t = Date.now();
  const out = await render(shotPrompt(s), seed, prefix);
  console.log(`  ✅ ช็อต ${n}/${ep.shots.length} ${out} (${Math.round((Date.now() - t) / 1000)} วิ) — ${s.sub || ''}`);
}
console.log(`เสร็จใน ${Math.round((Date.now() - t0) / 60000)} นาที → C:\\AI\\ComfyUI_windows_portable\\ComfyUI\\output\\series\\${slug}`);
console.log(`ซับ/บทพากย์ → ${outDir}`);
