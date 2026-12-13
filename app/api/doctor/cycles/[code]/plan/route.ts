import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { sanitizePlan } from "@/lib/plan";

// الطبيب يحفظ خطة المتابعة لدورة مريض: الوحدات والمدة والملاحظة. لا تُحفظ أي بيانات شخصية هنا
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code: rawCode } = await params;
  const code = decodeURIComponent(rawCode).toUpperCase();

  const plan = sanitizePlan(await req.json().catch(() => null));
  if (!plan) return NextResponse.json({ error: "errBadValues" }, { status: 400 });

  const res = await prisma.cycle.updateMany({
    where: { code },
    data: { activeModules: plan.activeModules, durationDays: plan.durationDays, focusNote: plan.focusNote },
  });
  if (!res.count) return NextResponse.json({ error: "errNotFound" }, { status: 404 });
  return NextResponse.json({ ok: true, plan });
}
