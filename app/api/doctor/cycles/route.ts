import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { CYCLE_DAYS, DAY_MS, newCode } from "@/lib/cycle";

export async function GET() {
  const cycles = await prisma.cycle.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { _count: { select: { checkIns: true, entries: true } } },
  });
  return NextResponse.json({
    cycles: cycles.map((c) => ({
      code: c.code,
      isDemo: c.isDemo,
      status: c.status,
      startedAt: c.startedAt.toISOString(),
      endsAt: c.endsAt.toISOString(),
      closedAt: c.closedAt?.toISOString() ?? null,
      reportSentAt: c.reportSentAt?.toISOString() ?? null,
      checkInDays: c._count.checkIns,
      entryCount: c._count.entries,
      plan: { activeModules: c.activeModules, durationDays: c.durationDays, focusNote: c.focusNote },
    })),
  });
}

export async function POST() {
  let code = newCode();
  for (let i = 0; i < 5 && (await prisma.cycle.findUnique({ where: { code } })); i++) code = newCode();

  const now = new Date();
  await prisma.cycle.create({
    data: { code, startedAt: now, endsAt: new Date(now.getTime() + CYCLE_DAYS * DAY_MS) },
  });
  return NextResponse.json({ code });
}
