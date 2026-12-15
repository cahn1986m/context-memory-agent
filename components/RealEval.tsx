"use client";

import { useEffect, useState } from "react";
import { t, type Key, type Lang } from "@/lib/i18n";
import { REAL_SCRIPT, type RealScore } from "@/lib/realEval";

const KIND_KEY: Record<string, Key> = {
  repeat: "spRepeat",
  wordFinding: "spWord",
  timeConfusion: "spTime",
  trailing: "spTrail",
};
const STORE = "molahaza-real-eval-code";

/** الدقة على كلام حقيقي: يقرأ ما حكم به التطبيق على تسجيلات دورة تجربة ويقارنه بالنص الثابت */
export function RealEval({ lang }: { lang: Lang }) {
  const tt = (k: Key, v?: Record<string, string | number>) => t(lang, k, v);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<RealScore | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const n = REAL_SCRIPT.length;

  async function run(c: string) {
    const v = c.trim().toUpperCase();
    if (!v) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/doctor/real-eval", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: v }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setRes(null);
        setErr(d.error === "notFound" ? tt("rvNotFound") : d.error === "demo" ? tt("rvDemo") : tt("evError"));
        return;
      }
      localStorage.setItem(STORE, v);
      setRes(d.score as RealScore);
    } catch {
      setErr(tt("evError"));
    } finally {
      setBusy(false);
    }
  }

  // آخر رمز فُحص يُعاد فحصه عند فتح الصفحة (قراءة فقط، بلا تكلفة)
  useEffect(() => {
    const saved = localStorage.getItem(STORE);
    if (saved) {
      setCode(saved);
      run(saved);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const kindName = (k: string) => (KIND_KEY[k] ? tt(KIND_KEY[k]) : k);
  const kinds = (ks: string[]) => (ks.length ? ks.map(kindName).join(" + ") : tt("rvNone"));

  return (
    <section className="card space-y-3">
      <h2 className="font-medium text-sage-700">{tt("rvTitle")}</h2>
      <p className="text-sm text-stone-600">{tt("rvIntro", { n })}</p>
      <div className="flex gap-2">
        <input
          className="input"
          dir="ltr"
          placeholder={tt("rvCode")}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <button type="button" className="btn-primary" onClick={() => run(code)} disabled={busy || !code.trim()}>
          {busy ? tt("evRunning") : tt("rvRun")}
        </button>
      </div>
      {err && <p className="text-sm text-amber-800">{err}</p>}
      {res && res.recorded === 0 && <p className="text-sm text-stone-600">{tt("rvEmpty")}</p>}
      {res && res.recorded > 0 && (
        <div className="space-y-2 text-sm">
          <p>{tt("rvRecorded", { r: res.recorded, n: res.lines })}</p>
          <p className="font-medium text-ink">{tt("rvExact", { ok: res.exact, r: res.recorded })}</p>
          <p>{tt("rvCaught", { c: res.caught, m: res.markerLines })}</p>
          <p>{tt("rvFalse", { fa: res.falseAlarmLines, nm: res.noMarkerLines })}</p>
          <ul className="space-y-1">
            {Object.entries(res.perKind).map(([k, v]) => (
              <li key={k}>{tt("evKind", { kind: kindName(k), tp: v.tp, all: v.tp + v.fn, fp: v.fp })}</li>
            ))}
          </ul>
          <p className="text-xs text-stone-500">{tt("rvMethod", { c: res.byClaude, r: res.recorded, v: res.voice })}</p>
          {res.extra > 0 && <p className="text-xs text-stone-500">{tt("rvExtra", { x: res.extra })}</p>}
          <p className="text-xs text-amber-800">{tt("rvCaveat", { r: res.recorded })}</p>
          <details className="text-xs text-stone-600">
            <summary>{tt("rvLines")}</summary>
            <ul className="mt-1 space-y-0.5" dir="ltr">
              {res.results.map((l) => (
                <li key={l.n}>
                  {l.ok === null ? "—" : l.ok ? "✓" : "✗"} {l.n}. expected [{kinds(l.expect)}] · app [
                  {l.got === null ? "not recorded" : kinds(l.got)}]
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
      <details className="text-sm text-stone-700">
        <summary>{tt("rvScript", { n })}</summary>
        <p className="mt-2 text-xs text-stone-500">{tt("rvHow")}</p>
        <ol className="mt-2 space-y-1" dir="ltr">
          {REAL_SCRIPT.map((l) => (
            <li key={l.n}>
              {l.n}. {l.text} <span className="text-xs text-stone-500">({kinds(l.expect)})</span>
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}
