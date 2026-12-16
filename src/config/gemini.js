import { HttpError } from '../utils/validators.js';

// GEMINI_MODEL=model1,model2   GEMINI_API_KEYS=key1,key2,key3
// প্রথম model এ key গুলো ঘুরিয়ে চেষ্টা হয়। সব key ব্যর্থ হলে পরের model।
const list = (v) => (v || '').split(',').map((s) => s.trim()).filter(Boolean);
let rr = 0;

export async function geminiText(prompt) {
  const models = list(process.env.GEMINI_MODEL);
  const keys = list(process.env.GEMINI_API_KEYS);
  if (!models.length || !keys.length) {
    throw new HttpError(503, 'Gemini সেট করা নেই (GEMINI_MODEL ও GEMINI_API_KEYS দিন)');
  }
  const start = rr++ % keys.length;
  for (const model of models) {
    for (let i = 0; i < keys.length; i++) {
      const key = keys[(start + i) % keys.length];
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.4, responseMimeType: 'application/json' },
            }),
            signal: AbortSignal.timeout(20000),
          }
        );
        if (res.ok) {
          const data = await res.json();
          const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
          if (text) return text;
        } else {
          console.error(`Gemini ${model} key#${(start + i) % keys.length} → HTTP ${res.status}`);
        }
      } catch (e) {
        console.error(`Gemini ${model} key#${(start + i) % keys.length} →`, e.message);
      }
    }
  }
  throw new HttpError(503, 'Gemini এখন সাড়া দিচ্ছে না, একটু পরে আবার চেষ্টা করুন');
}
