import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { cycleFromRequest } from "@/lib/session";
import { dayIndexOf } from "@/lib/cycle";

export async function POST(req: NextRequest) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  if (cycle.status !== "active") return NextResponse.json({ error: "errCycleClosed" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  // سؤال النوم انشال من الواجهة: النوم بينحسب من الصوت. 0 = ما في جواب نوم
  const sleep = [1, 2, 3].includes(Number(body.sleep)) ? Number(body.sleep) : 0;
  const pressure = Number(body.pressure);
  if (![1, 2, 3].includes(pressure)) {
    return NextResponse.json({ error: "errBadValues" }, { status: 400 });
  }

  const day = dayIndexOf(cycle.startedAt);
  await prisma.checkIn.upsert({
    where: { cycleId_dayIndex: { cycleId: cycle.id, dayIndex: day } },
    update: { sleep, pressure },
    create: { cycleId: cycle.id, dayIndex: day, sleep, pressure },
  });
  return NextResponse.json({ ok: true });
}
