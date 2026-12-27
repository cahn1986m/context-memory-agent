import { NextRequest, NextResponse } from "next/server";
import { cycleFromRequest } from "@/lib/session";
import { loadMonthly, readSentReport, specialistLines, patternLines, reportHash } from "@/lib/monthlyStore";
import { monthlyReflection } from "@/lib/monthlyAi";

export const maxDuration = 60;

// التقرير الشهري: تقرير المستخدم (أنماط + مشاكل وكيف طلع منها + دروس + شو انضاف لذاكرته)،
// وتقرير المختص (أنماط بس، بلا ولا كلمة من كلامه). تقرير المختص ثابت: بيشوفه كامل وبيقرر يبعت أو لا
export async function GET(req: NextRequest) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  const lang = req.nextUrl.searchParams.get("lang") === "ar" ? "ar" : "en";
  const now = new Date();
  const { m, notes } = await loadMonthly(cycle.id, now);
  const today = new Date(now.getTime() + 4 * 3600_000).toISOString().slice(0, 10);
  const reflection = await monthlyReflection(cycle.id, lang, notes, today);
  const specialist = specialistLines(m, lang);
  const sent = await readSentReport(cycle.id);
  return NextResponse.json(
    {
      period: { from: m.from.toISOString(), to: m.to.toISOString() },
      user: { patterns: patternLines(m, lang), ...reflection, added: m.current.added },
      specialist: { lines: specialist, hash: reportHash(specialist) },
      sentAt: sent?.sentAt ?? null,
      demoCode: cycle.isDemo ? cycle.code : null,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
