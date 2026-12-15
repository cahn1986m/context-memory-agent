"use client";

import { useState } from "react";
import { t, type Key, type Lang } from "@/lib/i18n";

type Score = {
  cases: number;
  exact: number;
  perKind: Record<string, { tp: number; fp: number; fn: number }>;
  falseAlarmCases: number;
  noMarkerCases: number;
  misses: { id: string; expect: string[]; got: string[] }[];
};
type Res = { score: Score; byClaude: number; total: number; costUsd: number };

const KIND_KEY: Record<string, Key> = {
  repeat: "spRepeat",
  wordFinding: "spWord",
  timeConfusion: "spTime",
  trailing: "spTrail",
};

/** زر فحص الدقة على جمل الاختبار المصطنعة، مع النتيجة الصريحة (صح، فائت، إنذار كاذب) */
export function MarkerEval({ lang, cases }: { lang: Lang; cases: number }) {
  const tt = (k: Key, v?: Record<string, string | number>) => t(lang, k, v);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Res | null>(null);
  const [err, setErr] = useState(false);

  async function run() {
    setBusy(true);
    setErr(false);
    try {
      const r = await fetch("/api/doctor/markers-eval", { method: "POST" });
      if (!r.ok) throw new Error();
      setRes((await r.json()) as Res);
    } catch {
      setErr(true);
    } finally {
      setBusy(false);
    }
  }

  const kindName = (k: string) => (KIND_KEY[k] ? tt(KIND_KEY[k]) : k);

  return (
    <section className="card space-y-3">
      <h2 className="font-medium text-sage-700">{tt("evTitle")}</h2>
      <p className="text-sm text-stone-600">{tt("evIntro", { n: cases })}</p>
      <button type="button" className="btn-primary" onClick={run} disabled={busy}>
        {busy ? tt("evRunning") : tt("evRun")}
      </button>
      {err && <p className="text-sm text-amber-800">{tt("evError")}</p>}
      {res && (
        <div className="space-y-2 text-sm">
          <p className="font-medium text-ink">{tt("evExact", { ok: res.score.exact, n: res.score.cases })}</p>
          <p>{tt("evFalse", { fa: res.score.falseAlarmCases, n: res.score.noMarkerCases })}</p>
          <ul className="space-y-1">
            {Object.entries(res.score.perKind).map(([k, v]) => (
              <li key={k}>{tt("evKind", { kind: kindName(k), tp: v.tp, all: v.tp + v.fn, fp: v.fp })}</li>
            ))}
          </ul>
          <p className="text-xs text-stone-500">
            {tt("evMethod", { m: res.byClaude === res.total ? "Claude" : `Claude ${res.byClaude} / ${res.total}` })}
          </p>
          {res.byClaude === 0 && <p className="text-xs text-amber-800">{tt("evNoKey")}</p>}
          {res.score.misses.length > 0 && (
            <details className="text-xs text-stone-600">
              <summary>
                {tt("evMisses")} ({res.score.misses.length})
              </summary>
              <ul className="mt-1 space-y-0.5" dir="ltr">
                {res.score.misses.map((m) => (
                  <li key={m.id}>
                    {m.id}: expected [{m.expect.join(", ") || "—"}] · got [{m.got.join(", ") || "—"}]
                  </li>
                ))}
              </ul>
            </details>
          )}
          <p className="text-xs text-stone-500">{tt("evSynthetic")}</p>
        </div>
      )}
    </section>
  );
}
