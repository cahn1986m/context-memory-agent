import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { cycleFromRequest } from "@/lib/session";
import { dayIndexOf } from "@/lib/cycle";

// يسجّل إكمال تمرين التنفس 20 ثانية لليوم الحالي فقط، ولا يُسمح به إن لم يكن ضمن خطة المريض
export async function POST(req: NextRequest) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  if (cycle.status !== "active") return NextResponse.json({ error: "errCycleEnded" }, { status: 403 });
  if (!cycle.activeModules.includes("breathing_20s")) {
    return NextResponse.json({ error: "errNotInPlan" }, { status: 403 });
  }

  await prisma.planActivity.create({
    data: { cycleId: cycle.id, dayIndex: dayIndexOf(cycle.startedAt), module: "breathing_20s" },
  });
  return NextResponse.json({ ok: true });
}
