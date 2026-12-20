import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { cycleFromRequest } from "@/lib/session";
import { daysLeft, dayIndexOf } from "@/lib/cycle";

// بيانات المريض فقط: لا تتضمن أي درجات أو مؤشرات
export async function GET(req: NextRequest) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });

  const now = new Date();
  const day = dayIndexOf(cycle.startedAt, now);
  const [checkIn, entries, transactions] = await Promise.all([
    prisma.checkIn.findUnique({ where: { cycleId_dayIndex: { cycleId: cycle.id, dayIndex: day } } }),
    prisma.entry.findMany({ where: { cycleId: cycle.id }, orderBy: { createdAt: "desc" }, take: 300 }),
    prisma.transaction.findMany({ where: { cycleId: cycle.id }, orderBy: { createdAt: "desc" }, take: 300 }),
  ]);

  return NextResponse.json({
    consented: !!cycle.consentAt,
    // "طمّني على ذاكرتي": آخر مرة انبعت، وكود الديمو حتى يفتح المستخدم التجريبي شو بيشوف الطبيب
    sharedAt: cycle.sharedAt ? cycle.sharedAt.toISOString() : null,
    demoCode: cycle.isDemo ? cycle.code : null,
    status: cycle.status,
    dayIndex: day,
    // تجربة الأسبوع: 7 أيام (الرمز يبقى مفتوحاً بضعة أيام زيادة إن تأخر المجرّب بالبدء)
    totalDays: cycle.pilotLabel ? cycle.durationDays : 30,
    daysLeft: cycle.pilotLabel
      ? Math.max(0, cycle.durationDays - dayIndexOf(cycle.startedAt, now))
      : daysLeft(cycle.endsAt, now),
    todayCheckIn: checkIn ? { sleep: checkIn.sleep, pressure: checkIn.pressure } : null,
    // خطة المتابعة: الوحدات المفعّلة والمدة والملاحظة التوجيهية فقط
    plan: { activeModules: cycle.activeModules, durationDays: cycle.durationDays, focusNote: cycle.focusNote },
    entries: entries.map((e) => ({
      id: e.id,
      dayIndex: e.dayIndex,
      text: e.text,
      source: e.source,
      kind: e.kind,
      done: e.done,
      task: e.task,
      person: e.person,
      timing: e.timing,
      remindAt: e.remindAt ? e.remindAt.toISOString() : null,
      hasAudio: !!e.audioMime,
      createdAt: e.createdAt.toISOString(),
    })),
    transactions: transactions.map((t) => ({
      id: t.id,
      dayIndex: t.dayIndex,
      kind: t.kind,
      amount: t.amount,
      currency: t.currency,
      category: t.category,
      note: t.note,
      createdAt: t.createdAt.toISOString(),
    })),
  });
}
