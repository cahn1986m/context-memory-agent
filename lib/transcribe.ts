// تفريغ صوتي عبر Groq Whisper (whisper-large-v3-turbo). اختياري: بلا GROQ_API_KEY تُرجع null.
// لا تُسجَّل الأصوات ولا النصوص في السجلات، ولا تُعرض أخطاء الخدمة للمستخدم.

const URL = "https://api.groq.com/openai/v1/audio/transcriptions";
export const WHISPER_MODEL = "whisper-large-v3-turbo";
const PROMPTS = {
  ar: "مصاريف، مهام، ملاحظات يومية، أرقام، درهم، ريال.",
  en: "Daily expenses, tasks, notes, numbers, AED, SAR.",
} as const;
const TIMEOUT_MS = 20000;
const MAX_TEXT = 2000;

/** يفرّغ الملف الصوتي. lang اختياري (ar أو en)، وبدونه تكتشف Whisper اللغة تلقائياً */
export async function transcribeWithGroq(file: File, lang?: "ar" | "en" | null): Promise<string | null> {
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key) return null;

  const form = new FormData();
  form.append("file", file, file.name || "audio.webm");
  form.append("model", WHISPER_MODEL);
  form.append("response_format", "json");
  form.append("temperature", "0");
  if (lang) form.append("language", lang);
  // تلميح قصير يساعد Whisper على الكلمات والأرقام المتوقعة في هذا التطبيق
  form.append("prompt", PROMPTS[lang ?? "en"]);

  try {
    const res = await fetch(URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { text?: unknown };
    if (typeof data.text !== "string") return null;
    const text = data.text.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT);
    return text || null;
  } catch {
    return null;
  }
}
