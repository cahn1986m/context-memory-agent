"use client";

import { useState } from "react";
import { t, type Key, type Lang } from "@/lib/i18n";

type Row = {
  at: string;
  ok: boolean;
  problem: string | null;
  words: number | null;
  wpm: number | null;
  pausesPerMin: number | null;
  longestPauseSec: number | null;
  fillers: number | null;
  note: string | null;
};

/** زر قياس الصوت بـ Gemini للتسجيلات الحقيقية التي لم تُقَس بعد، مع نتيجة كل تسجيل أو سبب فشله */
export function VoiceMeasure({ lang }: { lang: Lang }) {
  const tt = (k: Key, v?: Record<string, string | number>) => t(lang, k, v);
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [left, setLeft] = useState(0);
  const [err, setErr] = useState(false);

  async function run() {
    setBusy(true);
    setErr(false);
    try {
      const r = await fetch("/api/doctor/voice-measure", { method: "POST" });
      if (!r.ok) throw new Error();
      const d = (await r.json()) as { results: Row[]; left?: number };
      setRows(d.results);
      setLeft(d.left ?? 0);
    } catch {
      setErr(true);
    } finally {
      setBusy(false);
    }
  }

  const time = (iso: string) =>
    new Date(iso).toLocaleString(lang === "ar" ? "ar" : "en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <section className="card space-y-3">
      <h2 className="font-medium text-sage-700">{tt("vmTitle")}</h2>
      <p className="text-sm text-stone-600">{tt("vmIntro")}</p>
      <button type="button" className="btn-primary" onClick={run} disabled={busy}>
        {busy ? tt("vmRunning") : tt("vmRun")}
      </button>
      {err && <p className="text-sm text-amber-800">{tt("vmError")}</p>}
      {rows && rows.length === 0 && left === 0 && <p className="text-sm">{tt("vmNone")}</p>}
      {left > 0 && <p className="text-sm text-stone-600">{tt("vmLeft", { n: left })}</p>}
      {rows && rows.length > 0 && (
        <ul className="space-y-2 text-sm">
          {rows.map((r, i) => (
            <li key={i} className="border-b border-stone-100 pb-2">
              <span className="text-stone-500">{time(r.at)}: </span>
              {r.ok ? (
                <>
                  {tt("vmOk", {
                    wpm: r.wpm ?? 0,
                    p: r.pausesPerMin ?? 0,
                    l: r.longestPauseSec ?? 0,
                    f: r.fillers ?? 0,
                    w: r.words ?? 0,
                  })}
                  {r.note && <span className="block text-xs text-stone-500">{r.note}</span>}
                </>
              ) : (
                <span className="text-amber-800">
                  {tt("vmFail")}{" "}
                  <span dir="ltr" className="text-xs">
                    {r.problem ?? "?"}
                  </span>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
