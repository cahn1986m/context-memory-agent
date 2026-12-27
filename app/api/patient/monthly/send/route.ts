import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { cycleFromRequest } from "@/lib/session";
import { loadMonthly, saveSentReport, specialistLines, reportHash } from "@/lib/monthlyStore";

// "ابعت لمختصك": بينبعت تقرير الأنماط متل ما شافه المستخدم بالظبط، كله أو ولا شي، بلا تعديل.
// إذا تغيّر التقرير بين ما شافه وبين الإرسال (ملاحظة جديدة)، منرفض ومنطلب يشوفه من جديد
export async function POST(req: NextRequest) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { hash?: unknown; lang?: unknown };
  const lang = body.lang === "ar" ? "ar" : "en";
  const { m } = await loadMonthly(cycle.id);
  const lines = specialistLines(m, lang);
  const hash = reportHash(lines);
  if (typeof body.hash !== "string" || body.hash !== hash) {
    return NextResponse.json({ error: "reportChanged" }, { status: 409 });
  }
  const sentAt = new Date();
  await saveSentReport(cycle.id, { sentAt: sentAt.toISOString(), lang, lines, hash });
  await prisma.cycle.update({ where: { id: cycle.id }, data: { sharedAt: sentAt } });
  return NextResponse.json({ ok: true, sentAt: sentAt.toISOString() });
}
