import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { accessFromRequest } from "@/lib/doctorSession";
import { parseStored } from "@/lib/markers";
import { REAL_SCRIPT, buildRecordings, scoreReal, type RealKind } from "@/lib/realEval";

export const dynamic = "force-dynamic";

// دقة علامات الكلام على تسجيلات حقيقية لدورة تجربة واحدة: يقرأ ما حفظه التطبيق فعلاً
// (حكم Claude وقت التسجيل) ويقارنه بالنص الثابت. لا يستدعي أي خدمة، ولا يكتب شيئاً،
// ولا يعيد نص المريض: فقط أرقام الأسطر والأحكام.
export async function POST(req: NextRequest) {
  if (!accessFromRequest(req).full) return NextResponse.json({ error: "errDoctorLocked" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { code?: unknown };
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  if (!code) return NextResponse.json({ error: "noCode" }, { status: 400 });
  const cycle = await prisma.cycle.findUnique({ where: { code }, select: { id: true, isDemo: true } });
  if (!cycle) return NextResponse.json({ error: "notFound" }, { status: 404 });
  if (cycle.isDemo) return NextResponse.json({ error: "demo" }, { status: 400 });

  const [rows, entries] = await Promise.all([
    prisma.speechCheck.findMany({
      where: { cycleId: cycle.id },
      orderBy: { createdAt: "asc" },
      select: { method: true, source: true, markers: true, createdAt: true },
    }),
    prisma.entry.findMany({
      where: { cycleId: cycle.id },
      orderBy: { createdAt: "asc" },
      select: { text: true, createdAt: true },
    }),
  ]);
  const recs = buildRecordings(
    rows.map((r) => {
      const markers = parseStored(r.markers);
      return {
        at: r.createdAt.getTime(),
        method: r.method,
        source: r.source,
        kinds: markers.map((m) => m.kind as RealKind),
        quotes: markers.map((m) => m.quote),
      };
    }),
    entries.map((e) => ({ at: e.createdAt.getTime(), text: e.text })),
  );
  return NextResponse.json({ ok: true, score: scoreReal(REAL_SCRIPT, recs) });
}
