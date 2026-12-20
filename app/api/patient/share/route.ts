import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { cycleFromRequest } from "@/lib/session";

// "طمّني على ذاكرتي": يعلّم إنو المستخدم بعت نمط ذاكرته لطبيبه هلّق. ما في ولا كلمة من ملاحظاته،
// الطبيب بيشوف تقرير الأرقام والاتجاهات نفسه، مع تاريخ الطلب
export async function POST(req: NextRequest) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  const sharedAt = new Date();
  await prisma.cycle.update({ where: { id: cycle.id }, data: { sharedAt } });
  return NextResponse.json({ ok: true, sharedAt: sharedAt.toISOString() });
}
