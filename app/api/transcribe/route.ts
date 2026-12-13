import { NextRequest, NextResponse } from "next/server";
import { cycleFromRequest } from "@/lib/session";
import { MAX_AUDIO_BYTES } from "@/lib/limits";
import { transcribeWithGroq, WHISPER_MODEL } from "@/lib/transcribe";
import { groqCost } from "@/lib/pricing";
import { recordUsage } from "@/lib/usage";

export const maxDuration = 30;

const ALLOWED = ["webm", "mp4", "m4a", "ogg", "wav", "mpeg", "mp3", "flac"];

// تفريغ الصوت للمريض المسجّل فقط (Groq Whisper حصراً). أي خلل يعيد { fallback: true } ويعرض الواجهة رسالة خطأ
export async function POST(req: NextRequest) {
  const fallback = () => NextResponse.json({ fallback: true });

  const cycle = await cycleFromRequest(req);
  if (!cycle || cycle.status !== "active") return fallback();

  let file: File | null = null;
  let lang: "ar" | "en" | null = null;
  try {
    const form = await req.formData();
    const f = form.get("audio");
    if (f instanceof File) file = f;
    const l = form.get("lang");
    if (l === "ar" || l === "en") lang = l;
  } catch {
    return fallback();
  }

  if (!file || file.size === 0 || file.size > MAX_AUDIO_BYTES) return fallback();
  const ext = (file.name.split(".").pop() ?? "").toLowerCase();
  const mimeExt = (file.type.split("/")[1] ?? "").split(";")[0].toLowerCase();
  if (!ALLOWED.includes(ext) && !ALLOWED.includes(mimeExt)) return fallback();

  // نتيجة مرفوضة (لغة لا تطابق المختارة، أو صمت) تُعاد كفشل ليعرض الواجهة رسالة واضحة
  const result = await transcribeWithGroq(file, lang);
  if (result.seconds !== null) {
    await recordUsage({
      provider: "groq",
      model: WHISPER_MODEL,
      kind: "transcribe",
      seconds: result.seconds,
      costUsd: groqCost(result.seconds),
    });
  }
  return result.text ? NextResponse.json({ text: result.text }) : fallback();
}
