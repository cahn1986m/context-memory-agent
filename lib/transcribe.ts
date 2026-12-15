// تفريغ صوتي عبر ElevenLabs Speech-to-Text (scribe_v1). يتطلب ELEVENLABS_API_KEY على الخادم.
// لا تُسجَّل الأصوات ولا النصوص في السجلات، ولا تُعرض أخطاء الخدمة للمستخدم.
// السجلات تحوي بيانات تشخيصية فقط: اللغة المطلوبة، وطول النص، ونتيجة الفحص.

const URL = "https://api.elevenlabs.io/v1/speech-to-text";
export const STT_MODEL = "scribe_v1";
const TIMEOUT_MS = 25000;
const MAX_TEXT = 2000;

const ARABIC = /[؀-ۿ]/;

export type SttLang = "ar" | "en";

/**
 * النجاح يحمل النص، والفشل يحمل رمز خطأ مترجماً في الواجهة.
 * billed: هل وصل الطلب إلى الخدمة وردّت بنجاح، أي أن الاستهلاك يُفوتَّر حتى لو رُفض النص.
 */
export type Transcription =
  | { ok: true; text: string; billed: true }
  | { ok: false; error: "errNoSttKey" | "errTranscribeFailed" | "errNoSpeech" | "errWrongLang"; billed: boolean };

/** يتحقق أن النص يطابق اللغة المختارة: العربية تحتاج حروفاً عربية، والإنجليزية لا تقبلها */
export function matchesLanguage(text: string, lang: SttLang): boolean {
  return lang === "ar" ? ARABIC.test(text) : !ARABIC.test(text);
}

/** يفرّغ الملف الصوتي باللغة المحددة. بلا المفتاح يُرجع خطأ واضحاً يشير إلى ELEVENLABS_API_KEY */
export async function transcribeWithElevenLabs(file: File, lang: SttLang): Promise<Transcription> {
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) return { ok: false, error: "errNoSttKey", billed: false };

  const form = new FormData();
  form.append("file", file, file.name || "audio.webm");
  form.append("model_id", STT_MODEL);
  form.append("language_code", lang);
  form.append("tag_audio_events", "false"); // بلا وسوم مثل (laughter) في النص المحفوظ

  let data: { text?: unknown; language_code?: unknown; language_probability?: unknown };
  try {
    const res = await fetch(URL, {
      method: "POST",
      headers: { "xi-api-key": key },
      body: form,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) {
      console.warn("[transcribe] elevenlabs http", res.status);
      return { ok: false, error: "errTranscribeFailed", billed: false };
    }
    data = (await res.json()) as typeof data;
  } catch {
    console.warn("[transcribe] elevenlabs request failed");
    return { ok: false, error: "errTranscribeFailed", billed: false };
  }

  const raw = typeof data.text === "string" ? data.text : "";
  const text = raw.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT);
  const scriptOk = text ? matchesLanguage(text, lang) : false;

  // تشخيص بدون نص المريض: اللغة المطلوبة، واللغة التي سمعتها الخدمة، وطول النص
  console.info(
    "[transcribe]",
    JSON.stringify({
      requested: lang,
      heard: typeof data.language_code === "string" ? data.language_code : null,
      prob: typeof data.language_probability === "number" ? Math.round(data.language_probability * 100) / 100 : null,
      chars: text.length,
      scriptOk,
    }),
  );

  if (!text) return { ok: false, error: "errNoSpeech", billed: true };
  if (!scriptOk) return { ok: false, error: "errWrongLang", billed: true };
  return { ok: true, text, billed: true };
}
