import { NextRequest, NextResponse } from "next/server";
import { accessFromRequest } from "@/lib/doctorSession";
import { detectMarkers, MARKER_MODEL, type MarkerKind, type MarkerMethod } from "@/lib/markers";
import { EVAL_CASES, EVAL_NOW, scoreEval } from "@/lib/markerEval";
import { claudeCost } from "@/lib/pricing";
import { recordUsage } from "@/lib/usage";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

// فحص دقة علامات الكلام على جمل اختبار مصطنعة (lib/markerEval.ts). لا يقرأ ولا يكتب بيانات مرضى.
// يسجّل استهلاك Claude فقط، كأي طلب آخر.
export async function POST(req: NextRequest) {
  if (!accessFromRequest(req).full) return NextResponse.json({ error: "errDoctorLocked" }, { status: 401 });
  const results: { id: string; got: MarkerKind[]; method: MarkerMethod }[] = [];
  let inTok = 0;
  let outTok = 0;
  const queue = [...EVAL_CASES];
  async function worker() {
    for (let c = queue.shift(); c; c = queue.shift()) {
      const r = await detectMarkers(c.sentence, c.prior, EVAL_NOW);
      if (r.usage) {
        inTok += r.usage.inputTokens;
        outTok += r.usage.outputTokens;
      }
      results.push({ id: c.id, got: r.markers.map((m) => m.kind), method: r.method });
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  if (inTok || outTok) {
    await recordUsage({
      provider: "anthropic",
      model: MARKER_MODEL,
      kind: "markers",
      inputTokens: inTok,
      outputTokens: outTok,
      costUsd: claudeCost(inTok, outTok),
    });
  }
  const score = scoreEval(results);
  const byClaude = results.filter((r) => r.method === "claude").length;
  return NextResponse.json({ ok: true, score, byClaude, total: results.length, costUsd: claudeCost(inTok, outTok) });
}
