// ค่าตั้งค่าของบอท (อ่านจาก .env ตอนรันในเครื่อง / Environment Variables บน Vercel)
const e = (k, d = '') => (process.env[k] ?? '').trim() || d;

export const env = {
  botToken: e('TELEGRAM_BOT_TOKEN'),
  ownerChatId: e('TELEGRAM_CHAT_ID'),
  webhookSecret: e('TELEGRAM_WEBHOOK_SECRET'),
  cronSecret: e('CRON_SECRET'),
  geminiKey: e('GEMINI_API_KEY'),
  // ฟรีเทียร์ได้ ~20 ครั้ง/วัน/โมเดล → ใส่หลายโมเดลคั่นด้วย , ระบบจะไล่ใช้ตัวถัดไปเมื่อโควตาเต็ม
  geminiModels: e('GEMINI_MODEL', 'gemini-3.5-flash,gemini-3.5-flash-lite,gemini-flash-lite-latest,gemini-2.5-flash')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean),
  ollamaUrl: e('OLLAMA_URL', 'http://localhost:11434'),
  ollamaModel: e('OLLAMA_MODEL', 'qwen2.5vl'),
  llmProvider: e('LLM_PROVIDER', 'auto'), // auto | gemini | ollama | template
};
