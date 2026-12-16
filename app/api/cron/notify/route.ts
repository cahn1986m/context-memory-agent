import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { pushToCycle } from "@/lib/push";
import { nudgeDue } from "@/lib/nudge";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// يعمل كل دقيقة (vercel.json): 1) تذكير المهام بوقتها 2) "سجّل ملاحظتك" 3 مرات باليوم.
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
    }));
  }

  // 2) "سجّل ملاحظتك": للمستخدمين الذين سمحوا بالإشعارات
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
