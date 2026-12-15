import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { accessFromRequest } from "@/lib/doctorSession";
import { canSeeCycle } from "@/lib/doctorAuth";

// وضع الديمو: إغلاق الدورة وإرسال التقرير إلى بوابة الطبيب
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const code = String(body.code ?? "").trim().toUpperCase();
  const cycle = await prisma.cycle.findUnique({ where: { code } });
  if (!cycle) return NextResponse.json({ error: "errCodeNotFound" }, { status: 404 });
  if (!canSeeCycle(accessFromRequest(req), cycle)) return NextResponse.json({ error: "errDoctorLocked" }, { status: 401 });

  const now = new Date();
  await prisma.cycle.update({
    where: { id: cycle.id },
    data: { status: "closed", closedAt: now, reportSentAt: now },
  });
  return NextResponse.json({ ok: true });
}
