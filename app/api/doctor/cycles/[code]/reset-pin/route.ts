import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { accessFromRequest } from "@/lib/doctorSession";

export const dynamic = "force-dynamic";

// المريض نسي رقمه السري: الطبيب (بكلمة السر) يمسح الرقم، فيختار المريض رقماً جديداً بالدخول القادم.
// كل الجلسات القديمة تسقط، وشاشة اختيار الرقم تخبر المريض بتاريخ إعادة الضبط، فلو لم يطلبها يعرف.
export async function POST(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  if (!accessFromRequest(req).full) return NextResponse.json({ error: "errDoctorLocked" }, { status: 401 });
  const { code: rawCode } = await params;
  const code = decodeURIComponent(rawCode).toUpperCase();
  const res = await prisma.cycle.updateMany({
    where: { code, isDemo: false },
    data: { pinHash: null, pinFails: 0, pinLockedUntil: null, pinResetAt: new Date() },
  });
  if (!res.count) return NextResponse.json({ error: "errNotFound" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
