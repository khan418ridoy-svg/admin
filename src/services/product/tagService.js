import { geminiText } from '../../config/gemini.js';

const clip = (v, n) => String(v ?? '').trim().slice(0, n);
const list = (v, n, m) => (Array.isArray(v) ? v.slice(0, n).map((x) => clip(x, m)).filter(Boolean) : []);

// শুধু নাম, বিবরণ, ক্যাটাগরি ও রঙ যায়। দাম বা buy price কখনো নয়।
export async function generateTags(input) {
  const name = clip(input.name, 150);
  const prompt = `তুমি বাংলাদেশের একটি ফ্যাশন অনলাইন শপের জন্য product এর search tag বানাচ্ছো।
Product: ${name}
বিবরণ: ${clip(input.description, 600) || 'নেই'}
Collection: ${list(input.collections, 6, 40).join(', ') || 'নেই'}
Category ও Subcategory: ${list(input.categories, 12, 40).join(', ') || 'নেই'}
রঙ: ${list(input.colors, 12, 30).join(', ') || 'নেই'}

নিয়ম:
- ৮ থেকে ১২টি ছোট tag দাও (প্রতিটি ৩০ অক্ষরের মধ্যে)।
- বেশিরভাগ ইংরেজি lowercase। ক্রেতারা বাংলায় যা খোঁজে এমন ২-৩টি বাংলা শব্দও দিতে পারো।
- দাম, ডিসকাউন্ট বা ব্র্যান্ড নাম দেবে না।
- শুধু JSON string array দাও, যেমন ["cotton","three piece","eid"]`;

  const raw = await geminiText(prompt);
  let arr;
  try {
    const parsed = JSON.parse(raw.replace(/```json|```/g, '').trim());
    arr = Array.isArray(parsed) ? parsed : parsed.tags;
  } catch {
    arr = raw.split(/[,\n]/);
  }
  const tags = (Array.isArray(arr) ? arr : [])
    .map((t) => String(t).replace(/^[\s"'\-•\d.]+|["'\s]+$/g, '').toLowerCase().slice(0, 30))
    .filter(Boolean);
  return [...new Set(tags)].slice(0, 12);
}
