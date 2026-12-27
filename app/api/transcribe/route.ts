import { NextRequest, NextResponse } from "next/server";
import { cycleFromRequest } from "@/lib/session";
import { MAX_AUDIO_BYTES } from "@/lib/limits";
import { transcribeWithElevenLabs, STT_MODEL, type SttLang } from "@/lib/transcribe";
import { elevenCost, estimateSecondsFromBytes } from "@/lib/pricing";
import { recordUsage } from "@/lib/usage";
import { prisma } from "@/lib/db";
import { dayIndexOf } from "@/lib/cycle";
import { measureFromWords } from "@/lib/voice";

export const maxDuration = 30;

const ALLOWED = ["webm", "mp4", "m4a", "ogg", "wav", "mpeg", "mp3", "flac"];

// تفريغ الصوت للمريض المسجّل فقط عبر ElevenLabs Speech-to-Text.
// النجاح: { text, voiceId }. الفشل: { error } برمز مترجم تعرضه الواجهة.
export async function POST(req: NextRequest) {
  const cycle = await cycleFromRequest(req);
  if (!cycle || cycle.status !== "active") {
    return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  }

  let file: File | null = null;
  let lang: SttLang = "en";
  try {
    const form = await req.formData();
    const f = form.get("audio");
    if (f instanceof File) file = f;
    if (form.get("lang") === "ar") lang = "ar";
  } catch {
    return NextResponse.json({ error: "errTranscribeFailed" }, { status: 400 });
  }

  if (!file || file.size === 0) return NextResponse.json({ error: "errTranscribeFailed" }, { status: 400 });
  if (file.size > MAX_AUDIO_BYTES) return NextResponse.json({ error: "errAudioLong" }, { status: 413 });

  const ext = (file.name.split(".").pop() ?? "").toLowerCase();
  const mimeExt = (file.type.split("/")[1] ?? "").split(";")[0].toLowerCase();
  if (!ALLOWED.includes(ext) && !ALLOWED.includes(mimeExt)) {
    return NextResponse.json({ error: "errTranscribeFailed" }, { status: 400 });
  }

  const result = await transcribeWithElevenLabs(file, lang);

  // تسجيل الاستهلاك: أرقام فقط. المدة تقديرية من حجم الملف، ولا يفشل التفريغ إن تعذّر التسجيل
  if (result.billed) {
    const seconds = estimateSecondsFromBytes(file.size, file.type);
    await recordUsage({
      provider: "elevenlabs",
      model: result.ok ? result.model : STT_MODEL,
      kind: "transcribe",
      seconds,
      costUsd: elevenCost(seconds),
    });
  }

  if (!result.ok) {
    // 422: الخدمة ردّت لكن النص فارغ أو بلغة غير لغة الصفحة. 502: الخدمة نفسها فشلت
    const status =
      result.error === "errNoSttKey" ? 503 : result.error === "errNoSpeech" || result.error === "errWrongLang" ? 422 : 502;
    return NextResponse.json({ error: result.error }, { status });
  }
  // قياس الصوت من توقيت الكلمات (نفس طلب التفريغ، بلا خدمة ثانية). يُحفظ معلّقاً بلا ملاحظة،
  // ويُربط بالملاحظة عند الحفظ عبر voiceId. القياس المعلّق الذي لا يُربط لا يدخل أي تقرير
  const measure = measureFromWords(result.words);
  let voiceId: string | null = null;
  if (measure) {
    try {
      const row = await prisma.voiceCheck.create({
        data: { cycleId: cycle.id, entryId: null, dayIndex: dayIndexOf(cycle.startedAt), method: "scribe", model: result.model, ...measure },
        select: { id: true },
      });
      voiceId = row.id;
    } catch {
      console.warn("[voice] save failed");
    }
  }
  return NextResponse.json({ text: result.text, voiceId, voice: measure ? "ok" : "fewWords" });
}
