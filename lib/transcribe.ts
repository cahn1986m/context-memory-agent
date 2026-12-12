// تفريغ صوتي عبر Groq Whisper (whisper-large-v3-turbo). اختياري: بلا GROQ_API_KEY تُرجع null.
// لا تُسجَّل الأصوات ولا النصوص في السجلات، ولا تُعرض أخطاء الخدمة للمستخدم.
// السجلات تحوي بيانات تشخيصية فقط: اللغة المطلوبة والمكتشفة، والمدة، وطول النص، ونتيجة الفحوص.

const URL = "https://api.groq.com/openai/v1/audio/transcriptions";
export const WHISPER_MODEL = "whisper-large-v3-turbo";
// تلميح ثنائي اللغة. لا نفرض اللغة: تفرضها الواجهة الإنجليزية على كلام عربي فيخرج نص خاطئ
const PROMPT = "مصاريف، مهام، ملاحظات يومية، أرقام، درهم، ريال. Daily expenses, tasks, notes, numbers, AED, SAR.";
const TIMEOUT_MS = 20000;
const MAX_TEXT = 2000;
// إن تجاوز متوسط احتمال الصمت هذا الحد، يُعامل المقطع كصمت ولا يُقبل
const MAX_NO_SPEECH = 0.5;

const ARABIC = /[؀-ۿ]/;

/** text: النص المقبول أو null. seconds: مدة الصوت التي فُوتّرت، تُسجَّل حتى لو رُفض النص */
export type Transcription = { text: string | null; seconds: number | null };

type GroqVerbose = {
  text?: unknown;
  language?: unknown;
  duration?: unknown;
  segments?: { no_speech_prob?: unknown }[];
};

/** يتحقق أن النص يطابق اللغة المختارة. اللغة المطلوبة فقط تُفحص، وبلا لغة (تلقائي) يُقبل كما هو */
export function matchesLanguage(text: string, lang: "ar" | "en" | null): boolean {
  if (lang === "ar") return ARABIC.test(text);
  if (lang === "en") return !ARABIC.test(text);
  return true;
}

/** يفرّغ الملف الصوتي. lang اختياري (ar أو en)، وبدونه تكتشف Whisper اللغة تلقائياً */
export async function transcribeWithGroq(file: File, lang?: "ar" | "en" | null): Promise<Transcription> {
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key) return { text: null, seconds: null };

  const form = new FormData();
  form.append("file", file, file.name || "audio.webm");
  form.append("model", WHISPER_MODEL);
  form.append("response_format", "verbose_json");
  form.append("temperature", "0");
  if (lang) form.append("language", lang);
  form.append("prompt", PROMPT);

  let data: GroqVerbose;
  try {
    const res = await fetch(URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) {
      console.warn("[transcribe] groq http", res.status);
      return { text: null, seconds: null };
    }
    data = (await res.json()) as GroqVerbose;
  } catch {
    console.warn("[transcribe] groq request failed");
    return { text: null, seconds: null };
  }

  const raw = typeof data.text === "string" ? data.text : "";
  const text = raw.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT);
  const probs = (data.segments ?? [])
    .map((s) => (typeof s.no_speech_prob === "number" ? s.no_speech_prob : null))
    .filter((p): p is number => p !== null);
  const noSpeech = probs.length ? probs.reduce((a, b) => a + b, 0) / probs.length : null;
  const scriptOk = matchesLanguage(text, lang ?? null);
  const silent = noSpeech !== null && noSpeech > MAX_NO_SPEECH;
  const accepted = !!text && scriptOk && !silent;

  // تشخيص بدون نص المريض
  console.info(
    "[transcribe]",
    JSON.stringify({
      requested: lang ?? "auto",
      detected: typeof data.language === "string" ? data.language : null,
      duration: typeof data.duration === "number" ? Math.round(data.duration * 10) / 10 : null,
      noSpeech: noSpeech === null ? null : Math.round(noSpeech * 100) / 100,
      chars: text.length,
      scriptOk,
      accepted,
    }),
  );

  return {
    text: accepted ? text : null,
    seconds: typeof data.duration === "number" ? data.duration : null,
  };
}
