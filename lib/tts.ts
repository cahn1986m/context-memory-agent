// قراءة بصوت طبيعي عبر ElevenLabs Text-to-Speech (نفس مفتاح ELEVENLABS_API_KEY يلي منستعمله للتفريغ).
// إذا فشل لأي سبب، المتصفح بيرجع لصوت التلفون. ما منخزّن الصوت ولا النص.

import { prisma } from "./db";

export const TTS_MODEL = "eleven_multilingual_v2";
// أصوات جاهزة من ElevenLabs بتحكي عربي وإنكليزي. ممكن تغييرها بدون كود من متغيرات الخادم
const VOICE_AR = process.env.ELEVENLABS_VOICE_AR?.trim() || "JBFqnCBsd6RMkjVDRZzb"; // George: دافي وهادي
const VOICE_EN = process.env.ELEVENLABS_VOICE_EN?.trim() || "EXAVITQu4vr4xnSDxMaL"; // Sarah
export const TTS_MAX_CHARS = 700;

/** تقدير الكلفة: multilingual v2 = رصيد لكل حرف. ~$0.22 لكل 1000 حرف على خطط ElevenLabs المدفوعة الصغيرة */
export function ttsCost(chars: number): number {
  const per1k = Number(process.env.ELEVENLABS_TTS_USD_PER_1K_CHARS);
  return (chars / 1000) * (Number.isFinite(per1k) && per1k > 0 ? per1k : 0.22);
}

async function noteTtsFailure(what: string): Promise<void> {
  console.warn("[tts] failed", what);
  try {
    const value = `${new Date().toISOString()} ${what}`.slice(0, 300);
    await prisma.appSetting.upsert({ where: { key: "lastTtsError" }, create: { key: "lastTtsError", value }, update: { value } });
  } catch {
    // تجاهل
  }
}

/** يرجّع الصوت mp3، أو null عند أي فشل */
export async function speakNatural(text: string, lang: "ar" | "en"): Promise<Buffer | null> {
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) return null;
  const voice = lang === "ar" ? VOICE_AR : VOICE_EN;
  try {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_64`, {
      method: "POST",
      headers: { "xi-api-key": key, "content-type": "application/json", accept: "audio/mpeg" },
      body: JSON.stringify({
        text: text.slice(0, TTS_MAX_CHARS),
        model_id: TTS_MODEL,
        voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.2, use_speaker_boost: true },
      }),
      signal: AbortSignal.timeout(20000),
      cache: "no-store",
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => null)) as { detail?: { status?: string } | string } | null;
      const kind = typeof err?.detail === "object" ? err?.detail?.status ?? "" : "";
      await noteTtsFailure(`${res.status} ${kind}`);
      return null;
    }
    return Buffer.from(await res.arrayBuffer());
  } catch (e) {
    await noteTtsFailure((e as Error)?.name ?? "error");
    return null;
  }
}
