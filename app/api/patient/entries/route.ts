import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { cycleFromRequest } from "@/lib/session";
import { dayIndexOf } from "@/lib/cycle";
import { extractContext } from "@/lib/context";
import { MAX_AUDIO_BYTES } from "@/lib/limits";

// يقبل JSON (نص فقط) أو multipart (نص + تسجيل صوتي اختياري)
export async function POST(req: NextRequest) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  if (cycle.status !== "active") return NextResponse.json({ error: "errCycleClosed" }, { status: 403 });

  const isForm = (req.headers.get("content-type") ?? "").includes("multipart/form-data");
  let text = "";
  let source: "voice" | "text" = "text";
  let kind: "task" | "note" = "note";
  let audio: File | null = null;

  if (isForm) {
    const form = await req.formData();
    text = String(form.get("text") ?? "").trim();
    source = form.get("source") === "voice" ? "voice" : "text";
    kind = form.get("kind") === "task" ? "task" : "note";
    const f = form.get("audio");
    if (f instanceof File && f.size > 0) audio = f;
  } else {
    const body = await req.json().catch(() => ({}));
    text = String(body.text ?? "").trim();
    source = body.source === "voice" ? "voice" : "text";
    kind = body.kind === "task" ? "task" : "note";
  }

  if (audio && audio.size > MAX_AUDIO_BYTES) return NextResponse.json({ error: "errAudioLong" }, { status: 413 });
  // تسجيل صوتي بلا نص (لم يلتقط المتصفح الكلام): نحفظ التسجيل ونضع نصاً افتراضياً
  if (!text && audio) text = "Voice note";
  if (text.length < 2) return NextResponse.json({ error: "errTextShort" }, { status: 400 });
  if (text.length > 2000) return NextResponse.json({ error: "errTextLong" }, { status: 400 });

  const ctx = extractContext(text);
  const entry = await prisma.entry.create({
    data: {
      cycleId: cycle.id,
      dayIndex: dayIndexOf(cycle.startedAt),
      text,
      source,
      kind,
      task: ctx.task,
      person: ctx.person,
      timing: ctx.timing,
    },
  });

  if (audio) {
    const mime = (audio.type || "audio/webm").split(";")[0];
    await prisma.$transaction([
      prisma.audioClip.create({ data: { entryId: entry.id, mime, data: Buffer.from(await audio.arrayBuffer()) } }),
      prisma.entry.update({ where: { id: entry.id }, data: { audioMime: mime } }),
    ]);
  }
  return NextResponse.json({ ok: true, hasAudio: !!audio });
}
