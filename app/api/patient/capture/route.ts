import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { cycleFromRequest } from "@/lib/session";
import { dayIndexOf } from "@/lib/cycle";
import { extractContext } from "@/lib/context";
import { classify } from "@/lib/classify";
import { MAX_AUDIO_BYTES } from "@/lib/limits";

// إدخال واحد ذكي: يقبل جملة (نص أو صوت) ويصنّفها إلى حركة مالية و/أو مهمة/ملاحظة
export async function POST(req: NextRequest) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  if (cycle.status !== "active") return NextResponse.json({ error: "errCycleClosed" }, { status: 403 });

  let text = "";
  let source: "voice" | "text" = "text";
  let audio: File | null = null;
  if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    const form = await req.formData();
    text = String(form.get("text") ?? "").trim();
    source = form.get("source") === "voice" ? "voice" : "text";
    const f = form.get("audio");
    if (f instanceof File && f.size > 0) audio = f;
  } else {
    const body = await req.json().catch(() => ({}));
    text = String(body.text ?? "").trim();
    source = body.source === "voice" ? "voice" : "text";
  }

  if (audio && audio.size > MAX_AUDIO_BYTES) return NextResponse.json({ error: "errAudioLong" }, { status: 413 });
  if (!text && audio) text = "Voice note";
  if (text.length < 2) return NextResponse.json({ error: "errSentenceShort" }, { status: 400 });
  if (text.length > 2000) return NextResponse.json({ error: "errTextLong" }, { status: 400 });

  const day = dayIndexOf(cycle.startedAt);
  const { transaction, entry } = classify(text);
  const created: { type: "transaction" | "entry"; id: string; label: string }[] = [];

  // الملاحظة/المهمة تحفظ الجملة كاملة مع السياق المستخرج
  let entryId: string | null = null;
  if (entry || audio) {
    const ctx = extractContext(text);
    const e = await prisma.entry.create({
      data: {
        cycleId: cycle.id,
        dayIndex: day,
        text,
        source,
        kind: entry?.kind ?? "note",
        task: ctx.task,
        person: ctx.person,
        timing: ctx.timing,
      },
    });
    entryId = e.id;
    created.push({ type: "entry", id: e.id, label: entry?.kind === "task" ? "Task" : "Note" });
    if (audio) {
      const mime = (audio.type || "audio/webm").split(";")[0];
      await prisma.$transaction([
        prisma.audioClip.create({ data: { entryId: e.id, mime, data: Buffer.from(await audio.arrayBuffer()) } }),
        prisma.entry.update({ where: { id: e.id }, data: { audioMime: mime } }),
      ]);
    }
  }

  if (transaction) {
    const t = await prisma.transaction.create({
      data: {
        cycleId: cycle.id,
        entryId,
        dayIndex: day,
        kind: transaction.kind,
        amount: transaction.amount,
        category: transaction.category,
        note: transaction.note,
      },
    });
    created.push({
      type: "transaction",
      id: t.id,
      label: `${transaction.kind === "expense" ? "Expense" : "Income"} ${transaction.amount} (${transaction.category})`,
    });
  }

  return NextResponse.json({ ok: true, created });
}
