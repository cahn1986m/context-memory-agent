// قياس الصوت عبر Gemini: يسمع التسجيل نفسه (مش النص) ويطلّع الوقفات والتردد.
// يتطلب GEMINI_API_KEY على الخادم. أي فشل (مفتاح ناقص، حد الخطة المجانية، صيغة غير مدعومة)
// يرجع null بصمت، والتسجيل والملاحظة يُحفظان عادي.
// السجلات تحوي أرقاماً تشخيصية فقط، بلا صوت ولا نص.

const BASE = "https://generativelanguage.googleapis.com/v1beta/models";
/** نماذج تسمح بها الخطة المجانية حسب صفحة الأسعار، بالترتيب. GEMINI_MODEL يتقدّم عليها إن وُجد */
// flash-lite أولاً: يرد خلال ثوانٍ على الخطة المجانية، بينما 3.6-flash تجاوز المهلة في التجربة الحية
export const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.6-flash", "gemini-2.5-flash"];
const TIMEOUT_MS = 20000;
/** Gemini يحسب 32 توكن لكل ثانية صوت */
const AUDIO_TOKENS_PER_SEC = 32;
/** أقصر وقفة تُعدّ (ثانية) */
export const PAUSE_MIN_SEC = 1;

export type VoiceMeasure = {
  seconds: number;
  words: number;
  pauses: number;
  pauseSec: number;
  longestPauseSec: number;
  fillers: number;
  restarts: number;
  note: string | null;
};

export type VoiceCall = {
  measure: VoiceMeasure | null;
  model: string | null;
  usage: { inputTokens: number; outputTokens: number } | null;
  /** سبب عدم وجود قياس، للتشخيص فقط (بلا صوت ولا نص): noKey، fewWords، أو رد Gemini */
  problem: string | null;
};

const PROMPT = `You are measuring speech timing in a short voice note. Listen to the audio itself.
The speaker may talk in Arabic (any dialect) or English. The timing rules are the same for both languages.
Return ONLY JSON with these fields:
{"usable": boolean, "speech_seconds": number, "pauses": [number], "filled_pauses": integer, "restarts": integer, "note": string}
- usable: false if there is no clear speech (silence, noise, music).
- speech_seconds: time from the first spoken word to the last spoken word, in seconds.
- pauses: the length in seconds of every silent gap of ${PAUSE_MIN_SEC} second or more BETWEEN words. Do not count silence before the first word or after the last word.
- filled_pauses: how many hesitation sounds like "um", "uh", "er", "ah", "emm", "aaa", Arabic "إممم" or "آآ", or a drawn-out sound while searching for a word.
- restarts: how many times the speaker stops and starts the same word or phrase again ("I went to the, to the shop").
- note: in English, at most 15 words, neutral description of how the speech sounds (pace, hesitation). No diagnosis, no medical words, no content of what was said.
Measure carefully. Do not guess beyond what you hear.`;

const clampNum = (x: unknown, lo: number, hi: number): number | null => {
  const n = typeof x === "number" ? x : typeof x === "string" ? Number(x) : NaN;
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null;
};

/** عدد الكلمات في النص الخام (كلمات عربية أو إنجليزية) */
export function countWords(text: string): number {
  return (text.match(/[\p{L}\p{N}']+/gu) ?? []).length;
}

/**
 * يحوّل رد Gemini إلى أرقام. audioSec = مدة الملف من توكنز الصوت (إن عُرفت) لتصحيح مدة الكلام.
 * يرجع null إن كان الرد غير صالح أو الكلام غير واضح أو قصير جداً.
 */
export function parseGemini(raw: string, words: number, audioSec: number | null): VoiceMeasure | null {
  let j: Record<string, unknown>;
  try {
    const m = raw.match(/\{[\s\S]*\}/);
    j = JSON.parse(m ? m[0] : raw) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (j.usable === false) return null;
  const maxSec = audioSec && audioSec > 0 ? audioSec : 600;
  let seconds = clampNum(j.speech_seconds, 0, maxSec);
  if (seconds === null || seconds < 1) seconds = audioSec;
  if (seconds === null || seconds < 1.5 || words < 3) return null;
  const list = Array.isArray(j.pauses) ? j.pauses : [];
  const pauses = list
    .map((x) => clampNum(x, 0, 60))
    .filter((x): x is number => x !== null && x >= PAUSE_MIN_SEC)
    .slice(0, 50);
  const pauseSec = Math.min(seconds, pauses.reduce((a, b) => a + b, 0));
  const note = typeof j.note === "string" ? j.note.replace(/\s+/g, " ").trim().slice(0, 140) : "";
  return {
    seconds: Math.round(seconds * 10) / 10,
    words,
    pauses: pauses.length,
    pauseSec: Math.round(pauseSec * 10) / 10,
    longestPauseSec: Math.round((pauses.length ? Math.max(...pauses) : 0) * 10) / 10,
    fillers: Math.round(clampNum(j.filled_pauses, 0, 100) ?? 0),
    restarts: Math.round(clampNum(j.restarts, 0, 100) ?? 0),
    note: note || null,
  };
}

/** صيغة الصوت كما يقبلها Gemini (audio/x-m4a ← audio/m4a إلخ) */
function geminiMime(mime: string): string {
  const m = mime.toLowerCase().split(";")[0].trim();
  if (m === "audio/x-m4a" || m === "audio/mp4") return "audio/m4a";
  if (m === "audio/x-wav" || m === "audio/wave") return "audio/wav";
  if (m === "video/webm") return "audio/webm";
  return m || "audio/webm";
}

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
    promptTokensDetails?: { modality?: string; tokenCount?: number }[];
  };
};

/** يرسل التسجيل إلى Gemini. يجرب النماذج بالترتيب إن كان النموذج غير متاح أو وصل حدّه */
export async function measureVoice(audio: Buffer, mime: string, transcript: string): Promise<VoiceCall> {
  const key = process.env.GEMINI_API_KEY?.trim();
  const fail = (problem: string): VoiceCall => ({ measure: null, model: null, usage: null, problem });
  if (!key) return fail("noKey");
  const words = countWords(transcript);
  if (words < 3) return fail("fewWords");

  const own = process.env.GEMINI_MODEL?.trim();
  const models = own ? [own, ...GEMINI_MODELS.filter((m) => m !== own)] : GEMINI_MODELS;
  const body = JSON.stringify({
    contents: [
      {
        role: "user",
        parts: [{ inline_data: { mime_type: geminiMime(mime), data: audio.toString("base64") } }, { text: PROMPT }],
      },
    ],
    generationConfig: { responseMimeType: "application/json", temperature: 0 },
  });

  const tried: string[] = [];
  for (const model of models) {
    let res: Response;
    try {
      res = await fetch(`${BASE}/${model}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": key, "content-type": "application/json" },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });
    } catch {
      console.warn("[voice] gemini request failed", model);
      tried.push(`${model}: no answer`);
      continue;
    }
    if (!res.ok) {
      // رسالة Google نفسها (مثل نوع ملف غير مدعوم) تفيد التشخيص ولا تحوي بيانات المريض
      const err = (await res.json().catch(() => ({}))) as { error?: { message?: unknown } };
      const why = typeof err.error?.message === "string" ? err.error.message.slice(0, 160) : "";
      console.warn("[voice] gemini http", res.status, model, why);
      tried.push(`${model}: ${res.status}${why ? ` ${why}` : ""}`);
      // 404 أو 403 أو 429: النموذج غير متاح لهذا المفتاح أو حد الخطة المجانية، جرّب التالي
      if (res.status === 404 || res.status === 429 || res.status === 403) continue;
      return { measure: null, model: null, usage: null, problem: tried.join(" | ") };
    }
    const data = (await res.json().catch(() => ({}))) as GeminiResponse;
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    const u = data.usageMetadata;
    const audioTokens = u?.promptTokensDetails?.find((d) => d.modality === "AUDIO")?.tokenCount ?? null;
    const audioSec = audioTokens ? audioTokens / AUDIO_TOKENS_PER_SEC : null;
    const measure = parseGemini(text, words, audioSec);
    console.info("[voice]", JSON.stringify({ model, ok: !!measure, audioSec, words }));
    return {
      measure,
      model,
      problem: measure ? null : "unreadable",
      usage: u
        ? {
            inputTokens: u.promptTokenCount ?? 0,
            outputTokens: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0),
          }
        : null,
    };
  }
  return fail(tried.join(" | ") || "noModel");
}
