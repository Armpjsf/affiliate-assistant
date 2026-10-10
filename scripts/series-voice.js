// สร้างเสียงพากย์ไทยทีละประโยคด้วย Gemini TTS (ฟรีเทียร์) → series/<slug>/out/voice/epN_sXX_k.wav
// ใช้: node --env-file=.env scripts/series-voice.js series/fridge-ghost/series.json --ep 1
// ไฟล์ที่สร้างแล้วจะไม่สร้างซ้ำ (ลบไฟล์ wav นั้นทิ้งถ้าอยากได้เสียงใหม่) — ประหยัดโควตา
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const key = (process.env.GEMINI_API_KEY ?? '').trim();
const MODELS = ['gemini-2.5-flash-preview-tts', 'gemini-3.1-flash-tts-preview', 'gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts', 'gemini-2.5-pro-preview-tts'];

const args = process.argv.slice(2);
const file = args.find((a) => a.endsWith('.json'));
const epArg = args.indexOf('--ep') >= 0 ? Number(args[args.indexOf('--ep') + 1]) : 0;
if (!file || !key) {
  console.error('ใช้: node --env-file=.env scripts/series-voice.js <series.json> [--ep N]   (ต้องมี GEMINI_API_KEY)');
  process.exit(1);
}
const series = JSON.parse(readFileSync(file, 'utf8'));
const outDir = path.join(path.dirname(path.resolve(file)), 'out', 'voice');
mkdirSync(outDir, { recursive: true });

/** PCM 16-bit mono → WAV */
function wav(pcm, rate = 24000) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

// ส่งเฉพาะบทพูด — บางโมเดลอ่านคำกำกับเสียงออกมาด้วยถ้าใส่ไป (เพศ/โทนเสียงมาจาก voiceName แทน)
// โควตาฟรีจำกัดต่อนาที: เจอ 429 ทุกโมเดล → รอ 65 วิ แล้วลองใหม่ (สูงสุด 6 รอบ)
async function tts(text, who) {
  const v = series.voices?.[who] ?? { voice: 'Leda' };
  for (let round = 0; round < 6; round++) {
    for (const model of MODELS) {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ parts: [{ text }] }],
          generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: v.voice } } } },
        }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) continue;
      const part = (await res.json()).candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
      if (!part) continue;
      const rate = Number(/rate=(\d+)/.exec(part.inlineData.mimeType)?.[1] ?? 24000);
      return { buf: wav(Buffer.from(part.inlineData.data, 'base64'), rate), model };
    }
    console.warn('    โควตาต่อนาทีเต็ม รอ 65 วินาที…');
    await new Promise((r) => setTimeout(r, 65_000));
  }
  throw new Error('โควตา TTS วันนี้หมด — รันใหม่พรุ่งนี้ (ไฟล์ที่ทำแล้วไม่ต้องทำซ้ำ)');
}

for (const ep of series.episodes) {
  if (epArg && ep.ep !== epArg) continue;
  console.log(`🎙 EP${ep.ep} ${ep.title}`);
  for (const [i, s] of ep.shots.entries()) {
    const lines = s.lines ?? (s.vo ? [{ who: 'NOON', text: s.vo }] : []);
    for (const [k, line] of lines.entries()) {
      const f = path.join(outDir, `ep${ep.ep}_s${String(i + 1).padStart(2, '0')}_${k + 1}.wav`);
      if (existsSync(f)) continue;
      const { buf, model } = await tts(line.text, line.who);
      writeFileSync(f, buf);
      console.log(`  ✅ ช็อต ${i + 1} ${line.who}: ${line.text} (${(buf.length / 48000).toFixed(1)} วิ, ${model})`);
    }
  }
}
