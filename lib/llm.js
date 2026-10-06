// เรียก AI ให้ตอบเป็น JSON — Gemini ก่อน, Ollama ในเครื่องเป็นตัวสำรอง; ไม่มีทั้งคู่ → คืน null (ผู้เรียกใช้แม่แบบแทน)
import { env } from './env.js';

function parseJson(text) {
  const start = text.search(/[[{]/);
  const end = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
  return JSON.parse(text.slice(start, end + 1));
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
      if (![429, 503, 404, 500].includes(err.status)) throw err;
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
