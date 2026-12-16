import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { accessFromRequest } from "@/lib/doctorSession";
import { deleteAfterMeasure } from "@/lib/audioRetention";
import { deleteClip, purgeExpiredClips } from "@/lib/audioPurge";
import { measureFromWords } from "@/lib/voice";
import { recordUsage } from "@/lib/usage";
import { transcribeWithElevenLabs, langOf, STT_MODEL } from "@/lib/transcribe";
import { elevenCost, estimateSecondsFromBytes } from "@/lib/pricing";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const MAX_CLIPS = 8;
const BUDGET_MS = 40000; // يتوقف قبل حد الدالة (60 ث) ويعيد ما قاسه، والباقي بضغطة ثانية

// يقيس التسجيلات الحقيقية الأحدث التي لم يُقَس صوتها بعد (مثلاً إن تعذّر القياس وقت التفريغ):
// يعيد تفريغها بـ ElevenLabs ويحسب الأرقام من توقيت الكلمات. يحفظ كل قياس ناجح، ويعيد لكل تسجيل:
// وقته، والنتيجة أو سبب الفشل. لا يعيد نص المستخدم ولا صوته: أرقام فقط.
export async function POST(req: NextRequest) {
  if (!accessFromRequest(req).full) return NextResponse.json({ error: "errDoctorLocked" }, { status: 401 });
  // التسجيلات التي فشل قياسها ومرّ عليها 24 ساعة تُحذف أولاً، فلا تُقاس
  await purgeExpiredClips();
  const clips = await prisma.audioClip.findMany({
    where: { entry: { voiceChecks: { none: {} }, cycle: { isDemo: false } } },
    orderBy: { createdAt: "desc" },
    take: MAX_CLIPS,
    select: {
      data: true,
      mime: true,
      createdAt: true,
      entry: { select: { id: true, text: true, dayIndex: true, cycleId: true } },
    },
  });

  const results: {
    at: string;
    ok: boolean;
    problem: string | null;
    words: number | null;
    wpm: number | null;
    pausesPerMin: number | null;
    longestPauseSec: number | null;
    fillers: number | null;
  }[] = [];

  const started = Date.now();
  let left = 0;
  for (const c of clips) {
    if (Date.now() - started > BUDGET_MS) {
      left++;
      continue;
    }
    const bytes = Buffer.from(c.data);
    const file = new File([bytes], "note", { type: c.mime });
    const tr = await transcribeWithElevenLabs(file, langOf(c.entry.text));
    if (tr.billed) {
      const seconds = estimateSecondsFromBytes(bytes.length, c.mime);
      await recordUsage({ provider: "elevenlabs", model: STT_MODEL, kind: "voice", seconds, costUsd: elevenCost(seconds) });
    }
    const m = tr.ok ? measureFromWords(tr.words) : null;
    const v = { problem: m ? null : tr.ok ? "fewWords" : tr.error };
    if (m) {
      await prisma.voiceCheck.create({
        data: {
          cycleId: c.entry.cycleId,
          entryId: c.entry.id,
          dayIndex: c.entry.dayIndex,
          method: "scribe",
          model: STT_MODEL,
          ...m,
        },
      });
    }
    // بعد قياس ناجح يُحذف التسجيل نفسه (للتسجيلات الجديدة فقط)، ويبقى النص والأرقام
    if (deleteAfterMeasure(!!m, v.problem)) await deleteClip(c.entry.id, c.createdAt);
    const min = m && m.seconds > 0 ? m.seconds / 60 : null;
    results.push({
      at: c.createdAt.toISOString(),
      ok: !!m,
      problem: v.problem,
      words: m ? m.words : null,
      wpm: m && min ? Math.round(m.words / min) : null,
      pausesPerMin: m && min ? Math.round((m.pauses / min) * 10) / 10 : null,
      longestPauseSec: m ? m.longestPauseSec : null,
      fillers: m ? m.fillers : null,
    });
  }

  return NextResponse.json({ ok: true, count: clips.length, left, results });
}
