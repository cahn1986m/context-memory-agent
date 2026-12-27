import { NextRequest, NextResponse } from "next/server";
import { cycleFromRequest } from "@/lib/session";
import { speakNatural, ttsCost, TTS_MODEL, TTS_MAX_CHARS } from "@/lib/tts";
import { addTashkeel } from "@/lib/tashkeel";
import { recordUsage } from "@/lib/usage";
import { claudeCost } from "@/lib/pricing";
import { AI_MODEL } from "@/lib/ai";
import { prisma } from "@/lib/db";
import { VOICE_MONTHLY_CAP, voiceMonthKey } from "@/lib/voiceCap";

export const maxDuration = 30;

// زر "اسمع": النص العربي بيتشكّل أولاً (للصوت بس)، بعدين صوت طبيعي من ElevenLabs (mp3).
// إذا الصوت الطبيعي ما زبط، منرجّع النص المشكّل بـ JSON وصوت التلفون بيقرأه. ما بيتخزن شي
export async function POST(req: NextRequest) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const text = String(body.text ?? "").replace(/\s+/g, " ").trim().slice(0, TTS_MAX_CHARS);
  const lang = body.lang === "ar" ? "ar" : "en";
  if (text.length < 2) return NextResponse.json({ error: "errSentenceShort" }, { status: 400 });

  let speak = text;
  if (lang === "ar") {
    const t = await addTashkeel(text);
    speak = t.text;
    if (t.usage) {
      await recordUsage({
        provider: "anthropic",
        model: AI_MODEL,
        kind: "tashkeel",
        inputTokens: t.usage.inputTokens,
        outputTokens: t.usage.outputTokens,
        costUsd: claudeCost(t.usage.inputTokens, t.usage.outputTokens),
      });
    }
  }

  // سقف الصوت الطبيعي: 30 سماع بالشهر، بعدها صوت التلفون مع ملاحظة صغيرة
  const key = voiceMonthKey(cycle.id, new Date());
  const row = await prisma.appSetting.findUnique({ where: { key } }).catch(() => null);
  const used = row ? Number(row.value) || 0 : 0;
  if (used >= VOICE_MONTHLY_CAP) {
    return NextResponse.json({ speak, capped: true, limit: VOICE_MONTHLY_CAP }, { headers: { "cache-control": "no-store" } });
  }

  const audio = await speakNatural(speak, lang);
  if (!audio) return NextResponse.json({ speak }, { headers: { "cache-control": "no-store" } });
  await prisma.appSetting
    .upsert({ where: { key }, create: { key, value: "1" }, update: { value: String(used + 1) } })
    .catch(() => null);
  await recordUsage({ provider: "elevenlabs", model: TTS_MODEL, kind: "tts", inputTokens: speak.length, costUsd: ttsCost(speak.length) });
  return new NextResponse(new Uint8Array(audio), { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
}
