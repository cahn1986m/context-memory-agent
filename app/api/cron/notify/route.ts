import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { pushToCycle } from "@/lib/push";
import { nudgeDue, slotKind } from "@/lib/nudge";
import { uaeDayStart } from "@/lib/day";
import { formatRemind } from "@/lib/remindTime";
import { todayPlan, dayTally, eveningMessage, morningMessage, type PlanTask } from "@/lib/daycycle";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// يعمل كل دقيقة (vercel.json): 1) تذكير المهام بوقتها 2) دورة اليوم: خطة الصبح 10، "سجّل ملاحظتك" 3 العصر، سؤال المسا 8.
// كل إشعار يُرسل مرة واحدة فقط (remindedAt و lastNudgeAt)، فاستدعاؤه أكثر لا يكرر شيئاً.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const now = new Date();
  let reminders = 0;
  let nudges = 0;

  // 1) تذكير المهام: ما حان وقته خلال الساعتين الأخيرتين ولم يُرسل
  const due = await prisma.entry.findMany({
    where: {
      kind: "task",
      done: false,
      remindedAt: null,
      remindAt: { lte: now, gte: new Date(now.getTime() - 2 * 3600_000) },
      cycle: { status: "active", isDemo: false },
    },
    select: { id: true, cycleId: true, text: true },
    take: 200,
  });
  for (const e of due) {
    // يُعلَّم أولاً حتى لا يتكرر لو تداخل تشغيلان
    const mark = await prisma.entry.updateMany({ where: { id: e.id, remindedAt: null }, data: { remindedAt: now } });
    if (!mark.count) continue;
    reminders += await pushToCycle(e.cycleId, (lang) => ({
      title: lang === "ar" ? "تذكير" : "Reminder",
      body: e.text.slice(0, 140),
      url: "/patient",
      tag: `task-${e.id}`,
      important: true,
    }));
  }

  // 2) دورة اليوم: للمستخدمين الذين سمحوا بالإشعارات
  const cycles = await prisma.cycle.findMany({
    where: { status: "active", isDemo: false, nudgesOn: true, pushSubs: { some: {} } },
    select: { id: true, lastNudgeAt: true, entries: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } } },
  });
  for (const c of cycles) {
    const slot = nudgeDue(now, c.lastNudgeAt, c.entries[0]?.createdAt ?? null);
    if (slot === "none") continue;
    const mark = await prisma.cycle.updateMany({
      where: { id: c.id, lastNudgeAt: c.lastNudgeAt },
      data: { lastNudgeAt: now },
    });
    if (!mark.count || slot === "skip") continue;
    const kind = slotKind(now);
    if (kind === "morning" || kind === "evening") {
      try {
        const msg = await dayCycleMessage(c.id, kind, now);
        nudges += await pushToCycle(c.id, (lang) => ({
          ...msg(lang === "ar" ? "ar" : "en"),
          url: kind === "evening" ? "/patient?plan=tomorrow" : "/patient?view=plan",
          tag: kind,
        }));
        continue;
      } catch {
        console.warn("[cron] day cycle message failed");
      }
    }
    nudges += await pushToCycle(c.id, (lang) => ({
      title: lang === "ar" ? "ملاحظة" : "Molahaza",
      body:
        lang === "ar"
          ? "كيف يومك؟ سجّل ملاحظة قصيرة بصوتك."
          : "How's your day going? Record a short voice note.",
      url: "/patient",
      tag: "nudge",
    }));
  }

  return NextResponse.json({ ok: true, reminders, nudges });
}

/** نص خطة الصبح أو سؤال المسا لمستخدم واحد، بحسب مهامه ومصروفه اليوم */
async function dayCycleMessage(cycleId: string, kind: "morning" | "evening", now: Date) {
  const [rows, spent] = await Promise.all([
    prisma.entry.findMany({
      where: { cycleId, kind: "task" },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { id: true, text: true, done: true, remindAt: true, createdAt: true },
    }),
    prisma.transaction.aggregate({
      where: { cycleId, kind: "expense", createdAt: { gte: uaeDayStart(now) }, OR: [{ currency: null }, { currency: "AED" }] },
      _sum: { amount: true },
    }),
  ]);
  const tasks: PlanTask[] = rows;
  const spentAed = spent._sum.amount ?? 0;
  if (kind === "evening") {
    const tally = dayTally(tasks, now);
    return (lang: "ar" | "en") => eveningMessage(lang, tally, spentAed);
  }
  const plan = todayPlan(tasks, now);
  return (lang: "ar" | "en") =>
    morningMessage(
      lang,
      plan.map((t) => ({ text: t.text, when: t.remindAt ? formatRemind(t.remindAt, now, lang) : null })),
    );
}
