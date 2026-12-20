import { NextRequest, NextResponse } from "next/server";
import { cycleFromRequest } from "@/lib/session";
import { speakNatural, ttsCost, TTS_MODEL, TTS_MAX_CHARS } from "@/lib/tts";
import { recordUsage } from "@/lib/usage";

export const maxDuration = 30;

// زر "اسمع": نص قصير بيرجع صوت طبيعي (mp3). للمستخدم المسجّل بس. ما بيتخزن شي
export async function POST(req: NextRequest) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const text = String(body.text ?? "").replace(/\s+/g, " ").trim().slice(0, TTS_MAX_CHARS);
  const lang = body.lang === "ar" ? "ar" : "en";
  if (text.length < 2) return NextResponse.json({ error: "errSentenceShort" }, { status: 400 });
  const audio = await speakNatural(text, lang);
  if (!audio) return NextResponse.json({ error: "ttsFailed" }, { status: 502 });
  await recordUsage({ provider: "elevenlabs", model: TTS_MODEL, kind: "tts", inputTokens: text.length, costUsd: ttsCost(text.length) });
  return new NextResponse(new Uint8Array(audio), { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
}
