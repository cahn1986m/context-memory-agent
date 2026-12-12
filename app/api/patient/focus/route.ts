import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { cycleFromRequest } from "@/lib/session";
import { dayIndexOf } from "@/lib/cycle";
import { summarizeFocus } from "@/lib/focus";

// يحفظ ملخص فحص التفاعل فقط (المتوسط والتذبذب والضغطات المتسرعة). لا تُحفظ الأزمنة الخام
export async function POST(req: NextRequest) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  if (cycle.status !== "active") return NextResponse.json({ error: "errCycleEnded" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const summary = summarizeFocus(body.reactions, body.falseStarts);
  if (!summary) return NextResponse.json({ error: "errBadValues" }, { status: 400 });

  await prisma.focusCheck.create({
    data: {
      cycleId: cycle.id,
      dayIndex: dayIndexOf(cycle.startedAt),
      avgReactionMs: summary.avgReactionMs,
      variabilityMs: summary.variabilityMs,
      falseStarts: summary.falseStarts,
    },
  });
  return NextResponse.json({ ok: true });
}
