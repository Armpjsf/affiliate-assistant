import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const env = process.env;
const num = (v: string | undefined, d: number) => (v && !Number.isNaN(Number(v)) ? Number(v) : d);

export const config = {
  shopee: {
    appId: env.SHOPEE_APP_ID?.trim() ?? '',
    secret: env.SHOPEE_SECRET?.trim() ?? '',
    endpoint: env.SHOPEE_ENDPOINT?.trim() || 'https://open-api.affiliate.shopee.co.th/graphql',
  },
  llm: {
    provider: (env.LLM_PROVIDER?.trim() || 'auto') as 'auto' | 'gemini' | 'ollama' | 'template',
    geminiKey: env.GEMINI_API_KEY?.trim() ?? '',
    geminiModel: env.GEMINI_MODEL?.split(',')[0]?.trim() || 'gemini-3.5-flash',
    ollamaUrl: env.OLLAMA_URL?.trim() || 'http://localhost:11434',
    ollamaModel: env.OLLAMA_MODEL?.trim() || 'qwen2.5:7b',
  },
  telegram: {
    token: env.TELEGRAM_BOT_TOKEN?.trim() ?? '',
    chatId: env.TELEGRAM_CHAT_ID?.trim() ?? '',
  },
  picks: num(env.DAILY_PICKS, 6),
  minRating: num(env.MIN_RATING, 4.5),
  minSales: num(env.MIN_SALES, 50),
  cooldownDays: num(env.COOLDOWN_DAYS, 14),
};

export type Niche = { id: string; label: string; weight: number; keywords: string[] };

export function loadNiches(): Niche[] {
  const raw = JSON.parse(readFileSync(path.join(ROOT, 'config', 'niches.json'), 'utf8'));
  return raw.niches as Niche[];
}
