// تفريغ صوتي عبر ElevenLabs Speech-to-Text (scribe_v3، وإذا فشل scribe_v1). يتطلب ELEVENLABS_API_KEY على الخادم.
// لا تُسجَّل الأصوات ولا النصوص في السجلات، ولا تُعرض أخطاء الخدمة للمستخدم.
// السجلات تحوي بيانات تشخيصية فقط: اللغة المطلوبة، وطول النص، ونتيجة الفحص.

const URL = "https://api.elevenlabs.io/v1/speech-to-text";
// scribe_v3 أدق موديل عندهم (أقل أخطاء بـ27% من v2) وبنفس السعر 0.20$ بالساعة. v1 احتياط إذا رفض
export const STT_MODEL = "scribe_v3";
export const STT_FALLBACK = "scribe_v1";
const TIMEOUT_MS = 25000;
const MAX_TEXT = 2000;

import type { SttWord } from "./voice";

const ARABIC = /[؀-ۿ]/;

export type SttLang = "ar" | "en";

/**
 * النجاح يحمل النص، والفشل يحمل رمز خطأ مترجماً في الواجهة.
 * billed: هل وصل الطلب إلى الخدمة وردّت بنجاح، أي أن الاستهلاك يُفوتَّر حتى لو رُفض النص.
 */
export type Transcription =
  | { ok: true; text: string; words: SttWord[]; billed: true; model: string }
  | { ok: false; error: "errNoSttKey" | "errTranscribeFailed" | "errNoSpeech" | "errWrongLang"; billed: boolean };

/** لغة نص محفوظ: عربية إن فيه حروف عربية */
export function langOf(text: string): SttLang {
  return ARABIC.test(text) ? "ar" : "en";
}

/** يتحقق أن النص يطابق اللغة المختارة: العربية تحتاج حروفاً عربية، والإنجليزية لا تقبلها */
export function matchesLanguage(text: string, lang: SttLang): boolean {
  return lang === "ar" ? ARABIC.test(text) : !ARABIC.test(text);
}

/** يفرّغ الملف الصوتي باللغة المحددة. بلا المفتاح يُرجع خطأ واضحاً يشير إلى ELEVENLABS_API_KEY */
export async function transcribeWithElevenLabs(file: File, lang: SttLang): Promise<Transcription> {
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) return { ok: false, error: "errNoSttKey", billed: false };

  const formFor = (model: string) => {
    const form = new FormData();
    form.append("file", file, file.name || "audio.webm");
    form.append("model_id", model);
    form.append("language_code", lang);
    form.append("tag_audio_events", "false"); // بلا وسوم مثل (laughter) في النص المحفوظ
    form.append("timestamps_granularity", "word"); // بداية ونهاية كل كلمة: منها نقيس سرعة الكلام والوقفات
    return form;
  };

  type SttResponse = { text?: unknown; language_code?: unknown; language_probability?: unknown; words?: unknown };
  let data = null as SttResponse | null;
  let model = STT_MODEL;
  for (const m of [STT_MODEL, STT_FALLBACK]) {
    model = m;
    try {
      const res = await fetch(URL, {
        method: "POST",
        headers: { "xi-api-key": key },
        body: formFor(m),
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });
      if (!res.ok) {
        console.warn("[transcribe] elevenlabs http", m, res.status);
        continue;
      }
      data = (await res.json()) as SttResponse;
      break;
    } catch {
      console.warn("[transcribe] elevenlabs request failed", m);
    }
  }
  if (!data) return { ok: false, error: "errTranscribeFailed", billed: false };
  const got: SttResponse = data;

  const raw = typeof got.text === "string" ? got.text : "";
  const text = raw.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT);
  const scriptOk = text ? matchesLanguage(text, lang) : false;

  // تشخيص بدون نص المريض: اللغة المطلوبة، واللغة التي سمعتها الخدمة، وطول النص
  console.info(
    "[transcribe]",
    JSON.stringify({
      requested: lang,
      heard: typeof got.language_code === "string" ? got.language_code : null,
      prob: typeof got.language_probability === "number" ? Math.round(got.language_probability * 100) / 100 : null,
      chars: text.length,
      scriptOk,
      model,
    }),
  );

  if (!text) return { ok: false, error: "errNoSpeech", billed: true };
  if (!scriptOk) return { ok: false, error: "errWrongLang", billed: true };
  const words: SttWord[] = Array.isArray(got.words)
    ? (got.words as Record<string, unknown>[])
        .filter((w) => w && typeof w.text === "string" && typeof w.start === "number" && typeof w.end === "number")
        .map((w) => ({ text: w.text as string, start: w.start as number, end: w.end as number, type: String(w.type ?? "word") }))
    : [];
  return { ok: true, text, words, billed: true, model };
}
