// เรียก AI ให้ตอบเป็น JSON — Gemini ก่อน, Ollama ในเครื่องเป็นตัวสำรอง; ไม่มีทั้งคู่ → คืน null (ผู้เรียกใช้แม่แบบแทน)
import { env } from './env.js';

// ดึง JSON ก้อนแรกที่วงเล็บครบคู่ (AI บางทีตอบ JSON แล้วมีของแถมต่อท้าย)
function parseJson(text) {
  const start = text.search(/[[{]/);
  if (start < 0) throw new Error('ไม่มี JSON ในคำตอบ');
  let depth = 0;
  let inStr = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (ch === '\\') i++;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') inStr = true;
    else if (ch === '{' || ch === '[') depth++;
    else if (ch === '}' || ch === ']') {
      depth--;
      if (depth === 0) return JSON.parse(text.slice(start, i + 1));
    }
  }
  throw new Error('JSON ไม่ครบ');
}

async function geminiOnce(model, prompt) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.geminiKey },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.9 },
    }),
    signal: AbortSignal.timeout(40_000),
  });
  if (!res.ok) {
    const err = new Error(`Gemini ${model} HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  return parseJson(data.candidates?.[0]?.content?.parts?.[0]?.text ?? '');
}

// โควตาเต็ม (429) / โมเดลไม่ว่าง (503) / ไม่มีโมเดลนี้ (404) → ลองโมเดลถัดไป
async function gemini(prompt) {
  let last;
  for (const model of env.geminiModels) {
    try {
      return await geminiOnce(model, prompt);
    } catch (err) {
      last = err;
      // ไม่มี status = อ่าน JSON ไม่ได้ → ลองโมเดลถัดไปเช่นกัน
      if (err.status && ![429, 503, 404, 500].includes(err.status)) throw err;
    }
  }
  throw last;
}

async function ollama(prompt) {
  const res = await fetch(`${env.ollamaUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: env.ollamaModel,
      messages: [{ role: 'user', content: prompt }],
      format: 'json',
      stream: false,
      options: { temperature: 0.8 },
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
  return parseJson((await res.json()).message?.content ?? '');
}

/** @returns {Promise<{data: any, source: 'gemini'|'ollama'} | null>} */
export async function llmJson(prompt) {
  const mode = env.llmProvider;
  const tries = [];
  if ((mode === 'auto' || mode === 'gemini') && env.geminiKey) tries.push(['gemini', gemini]);
  // บน Vercel ไม่มี Ollama — ใช้เฉพาะตอนรันในเครื่อง
  if ((mode === 'auto' || mode === 'ollama') && !process.env.VERCEL) tries.push(['ollama', ollama]);

  for (const [source, fn] of tries) {
    try {
      return { data: await fn(prompt), source };
    } catch (err) {
      console.warn(`AI (${source}) ไม่สำเร็จ: ${err.message}`);
    }
  }
  return null;
}
