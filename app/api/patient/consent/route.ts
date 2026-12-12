import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { cycleFromRequest } from "@/lib/session";

// يسجّل قبول المريض لشاشة الترحيب (مرة واحدة)
export async function POST(req: NextRequest) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  if (!cycle.consentAt) {
    await prisma.cycle.update({ where: { id: cycle.id }, data: { consentAt: new Date() } });
  }
  return NextResponse.json({ ok: true });
}
