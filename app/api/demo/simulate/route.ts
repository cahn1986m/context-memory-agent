import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { accessFromRequest } from "@/lib/doctorSession";
import { canSeeCycle } from "@/lib/doctorAuth";
import { simulateCycle } from "@/lib/simulate";

// توليد بيانات محاكاة لـ 30 يوماً: للدورات التجريبية فقط. يستبدل بيانات الدورة، فلا يُسمح به لدورات المرضى الحقيقيين
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const code = String(body.code ?? "").trim().toUpperCase();
  const cycle = await prisma.cycle.findUnique({ where: { code } });
  if (!cycle) return NextResponse.json({ error: "errCodeNotFound" }, { status: 404 });
  if (!canSeeCycle(accessFromRequest(req), cycle)) return NextResponse.json({ error: "errDoctorLocked" }, { status: 401 });
  if (!cycle.isDemo) return NextResponse.json({ error: "errNotDemo" }, { status: 403 });

  const result = await simulateCycle(cycle.id);
  return NextResponse.json({ ok: true, ...result });
}
