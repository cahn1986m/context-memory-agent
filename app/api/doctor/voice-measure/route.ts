import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { measureVoice } from "@/lib/voice";
import { recordUsage } from "@/lib/usage";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const MAX_CLIPS = 8;
const BUDGET_MS = 40000; // يتوقف قبل حد الدالة (60 ث) ويعيد ما قاسه، والباقي بضغطة ثانية

// يقيس بـ Gemini التسجيلات الحقيقية الأحدث التي لم يُقَس صوتها بعد (مثلاً إن فشل القياس وقت الحفظ).
// يحفظ كل قياس ناجح، ويعيد لكل تسجيل: وقته، والنتيجة أو سبب الفشل. لا يعيد نص المريض ولا صوته.
export async function POST() {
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
    note: string | null;
  }[] = [];

  const started = Date.now();
  let left = 0;
  for (const c of clips) {
    if (Date.now() - started > BUDGET_MS) {
      left++;
      continue;
    }
    const bytes = Buffer.from(c.data);
    const v = await measureVoice(bytes, c.mime, c.entry.text);
    if (v.usage && v.model) {
      await recordUsage({
        provider: "google",
        model: v.model,
        kind: "voice",
        inputTokens: v.usage.inputTokens,
        outputTokens: v.usage.outputTokens,
        costUsd: 0,
      });
    }
    const m = v.measure;
    if (m) {
      await prisma.voiceCheck.create({
        data: {
          cycleId: c.entry.cycleId,
          entryId: c.entry.id,
          dayIndex: c.entry.dayIndex,
          method: "gemini",
          model: v.model,
          ...m,
        },
      });
    }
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
      note: m ? m.note : null,
    });
  }

  return NextResponse.json({ ok: true, count: clips.length, left, results });
}
