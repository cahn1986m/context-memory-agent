import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { CYCLE_DAYS, DAY_MS, newCode } from "@/lib/cycle";
import { accessFromRequest } from "@/lib/doctorSession";
import { hasAnyAccess } from "@/lib/doctorAuth";

export const dynamic = "force-dynamic";

// قائمة الدورات: الدخول بكلمة السر يرى الكل، ورؤية الديمو ترى ديمو هذا المتصفح فقط
export async function GET(req: NextRequest) {
  const access = accessFromRequest(req);
  if (!hasAnyAccess(access)) return NextResponse.json({ error: "errDoctorLocked" }, { status: 401 });
  const cycles = await prisma.cycle.findMany({
    where: access.full ? {} : { isDemo: true, code: { in: access.demoCodes } },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { _count: { select: { checkIns: true, entries: { where: { dayIndex: { gte: 1 } } } } } },
  });
  return NextResponse.json({
    access: access.full ? "full" : "demo",
    cycles: cycles.map((c) => ({
      code: c.code,
      isDemo: c.isDemo,
      status: c.status,
      startedAt: c.startedAt.toISOString(),
      endsAt: c.endsAt.toISOString(),
      closedAt: c.closedAt?.toISOString() ?? null,
      reportSentAt: c.reportSentAt?.toISOString() ?? null,
      sharedAt: c.sharedAt?.toISOString() ?? null,
      checkInDays: c._count.checkIns,
      entryCount: c._count.entries,
      hasPin: !!c.pinHash,
      plan: { activeModules: c.activeModules, durationDays: c.durationDays, focusNote: c.focusNote },
    })),
  });
}

// كود مريض حقيقي جديد: بكلمة السر فقط
export async function POST(req: NextRequest) {
  if (!accessFromRequest(req).full) return NextResponse.json({ error: "errDoctorLocked" }, { status: 401 });
  let code = newCode();
  for (let i = 0; i < 5 && (await prisma.cycle.findUnique({ where: { code } })); i++) code = newCode();

  const now = new Date();
  await prisma.cycle.create({
    data: { code, startedAt: now, endsAt: new Date(now.getTime() + CYCLE_DAYS * DAY_MS) },
  });
  return NextResponse.json({ code });
}
