import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { simulateCycle } from "@/lib/simulate";

// وضع الديمو: توليد بيانات محاكاة لـ 30 يوماً لكود معيّن
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const code = String(body.code ?? "").trim().toUpperCase();
  const cycle = await prisma.cycle.findUnique({ where: { code } });
  if (!cycle) return NextResponse.json({ error: "errCodeNotFound" }, { status: 404 });

  const result = await simulateCycle(cycle.id);
  return NextResponse.json({ ok: true, ...result });
}
