"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { LangToggle } from "@/components/LangToggle";
import { useLang } from "@/lib/useLang";
import { t, errText, type Key, type Lang } from "@/lib/i18n";
import { MODULE_IDS, MODULE_KEYS, PLAN_DURATIONS, type ModuleId } from "@/lib/plan";

type CycleRow = {
  code: string;
  status: string;
  startedAt: string;
  endsAt: string;
  closedAt: string | null;
  reportSentAt: string | null;
  checkInDays: number;
  entryCount: number;
  plan: { activeModules: string[]; durationDays: number; focusNote: string | null };
};

/** مكتبة وحدات خطة المتابعة: يختار الطبيب الوحدات والمدة والملاحظة لكل مريض ويحفظها بنقرة */
function CarePlanEditor({ cycles, lang, onSaved }: { cycles: CycleRow[]; lang: Lang; onSaved: () => void }) {
  const tt = (k: Key, v?: Record<string, string | number>) => t(lang, k, v);
  const [code, setCode] = useState("");
  const [mods, setMods] = useState<ModuleId[]>([]);
  const [duration, setDuration] = useState<number>(30);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const current = cycles.find((c) => c.code === code) ?? cycles[0] ?? null;

  // عند اختيار مريض آخر نحمّل خطته الحالية في النموذج
  useEffect(() => {
    if (!current) return;
    setCode(current.code);
    setMods(current.plan.activeModules as ModuleId[]);
    setDuration(current.plan.durationDays);
    setNote(current.plan.focusNote ?? "");
    setSaved(false);
    setErr(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.code]);

  function toggle(m: ModuleId) {
    setSaved(false);
    setMods((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));
  }

  async function save() {
    if (!current) return;
    setSaving(true);
    setSaved(false);
    setErr(null);
    const res = await fetch(`/api/doctor/cycles/${current.code}/plan`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ activeModules: mods, durationDays: duration, focusNote: note }),
    });
    setSaving(false);
    if (!res.ok) {
      setErr(tt("saveFailed"));
      return;
    }
    setSaved(true);
    onSaved();
  }

  return (
    <section className="card space-y-5">
      <div className="space-y-1">
        <h2 className="font-medium text-sage-700">{tt("planSectionTitle")}</h2>
        <p className="text-sm text-stone-500">{tt("planSectionHelp")}</p>
      </div>

      {!current ? (
        <p className="text-sm text-stone-500">{tt("planNoCycle")}</p>
      ) : (
        <>
          <label className="block space-y-1 text-sm">
            <span className="text-stone-600">{tt("planPickCycle")}</span>
            <select dir="ltr" className="input font-mono" value={current.code} onChange={(e) => setCode(e.target.value)}>
              {cycles.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            {MODULE_IDS.map((m) => {
              const on = mods.includes(m);
              return (
                <button
                  type="button"
                  key={m}
                  aria-pressed={on}
                  onClick={() => toggle(m)}
                  className={`rounded-xl border p-4 text-start transition ${
                    on ? "border-sage-400 bg-sage-50" : "border-stone-200 bg-white hover:border-stone-300"
                  }`}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="font-medium text-ink">{tt(MODULE_KEYS[m].title)}</span>
                    <span
                      className={`mt-0.5 h-4 w-4 shrink-0 rounded border ${
                        on ? "border-sage-600 bg-sage-600" : "border-stone-300 bg-white"
                      }`}
                    />
                  </span>
                  <span className="mt-1 block text-xs text-stone-500">{tt(MODULE_KEYS[m].desc)}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-2">
            <p className="text-sm text-stone-600">{tt("planDuration")}</p>
            <div className="inline-flex rounded-xl bg-stone-100 p-1 text-sm" role="group">
              {PLAN_DURATIONS.map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={duration === d}
                  onClick={() => {
                    setSaved(false);
                    setDuration(d);
                  }}
                  className={`rounded-lg px-4 py-1.5 transition ${
                    duration === d ? "bg-white text-sage-700 shadow-sm" : "text-stone-600 hover:text-ink"
                  }`}
                >
                  {tt("planDays", { n: d })}
                </button>
              ))}
            </div>
          </div>

          <label className="block space-y-1 text-sm">
            <span className="text-stone-600">{tt("planNote")}</span>
            <textarea
              className="input min-h-[72px]"
              maxLength={300}
              value={note}
              onChange={(e) => {
                setSaved(false);
                setNote(e.target.value);
              }}
            />
          </label>

          {mods.length === 0 && <p className="text-xs text-stone-500">{tt("planNoneSelected")}</p>}

          <div className="flex flex-wrap items-center gap-3">
            <button className="btn-primary" onClick={save} disabled={saving}>
              {tt("planSave")}
            </button>
            {saved && <span className="text-sm text-sage-700">{tt("planSaved")}</span>}
            {err && <span className="text-sm text-rose-700">{err}</span>}
          </div>
        </>
      )}
    </section>
  );
}

function fmtDate(lang: Lang, iso: string | null) {
  return iso
    ? new Date(iso).toLocaleDateString(lang === "ar" ? "ar" : "en-US", { year: "numeric", month: "short", day: "numeric" })
    : "—";
}

export default function DoctorPage() {
  return (
    <Suspense fallback={null}>
      <DoctorInner />
    </Suspense>
  );
}

function DoctorInner() {
  const [lang] = useLang();
  const tt = (k: Key, v?: Record<string, string | number>) => t(lang, k, v);
  const [cycles, setCycles] = useState<CycleRow[]>([]);
  const [newCode, setNewCode] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/doctor/cycles", { cache: "no-store" });
    const data = await res.json();
    setCycles(data.cycles ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function createCycle() {
    const res = await fetch("/api/doctor/cycles", { method: "POST" });
    const data = await res.json();
    setNewCode(data.code);
    load();
  }

  // زر "Load 30-Day Demo Data": ينشئ دورة تجريبية جاهزة ويفتحها للمريض في هذا المتصفح
  async function loadDemo() {
    setBusy("demo");
    setNotice(null);
    const res = await fetch("/api/demo/quick", { method: "POST" });
    setBusy(null);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setNotice(errText(lang, data.error, "resetFailed"));
      return;
    }
    setNewCode(data.code);
    setNotice(tt("demoCreated", { code: data.code }));
    load();
  }

  async function demo(code: string, action: "simulate" | "close") {
    setBusy(code);
    setNotice(null);
    const res = await fetch(`/api/demo/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    setBusy(null);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setNotice(errText(lang, data.error, "resetFailed"));
      return;
    }
    setNotice(action === "simulate" ? tt("simulated", { code }) : tt("closedSent", { code }));
    load();
  }

  async function resetDemo() {
    if (!window.confirm(tt("resetConfirm"))) return;
    setBusy("reset");
    setNotice(null);
    const res = await fetch("/api/demo/reset", { method: "POST" });
    setBusy(null);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setNotice(tt("resetFailed"));
      return;
    }
    setNewCode(data.code);
    setNotice(tt("resetDone", { code: data.code }));
    load();
  }

  return (
    <main className="space-y-6" dir={lang === "ar" ? "rtl" : "ltr"}>
      <header className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-sage-700">{tt("doctorTitle")}</h1>
          <p className="text-sm text-stone-500">{tt("doctorSubtitle")}</p>
        </div>
        <LangToggle lang={lang} />
      </header>

      <section className="card space-y-4 border-sage-300 bg-sage-50/60 text-center">
        <p className="text-sm text-stone-700">{tt("demoHint")}</p>
        <button className="btn-primary w-full py-3 text-base" onClick={loadDemo} disabled={busy === "demo"}>
          {busy === "demo" ? tt("demoLoading") : tt("loadDemo")}
        </button>
      </section>

      <section className="card space-y-3 border-sage-200 bg-sage-50/60">
        <h2 className="font-medium text-sage-700">{tt("reportExplainTitle")}</h2>
        <ul className="list-disc space-y-1 ps-5 text-sm leading-relaxed text-stone-700">
          <li>{tt("reportExplain1")}</li>
          <li>{tt("reportExplain2")}</li>
          <li>{tt("reportExplain3")}</li>
        </ul>
        <p className="text-xs text-stone-500">{tt("reportExplainFoot")}</p>
      </section>

      <section className="card space-y-4">
        <button className="btn-primary w-full" onClick={createCycle}>
          {tt("createCode")}
        </button>
        {newCode && (
          <div className="rounded-xl bg-sage-50 p-4 text-center">
            <p className="text-sm text-stone-600">{tt("patientCode")}</p>
            <p dir="ltr" className="mt-1 font-mono text-2xl tracking-widest text-sage-700">{newCode}</p>
            <button className="btn-ghost mt-3 text-sm" onClick={() => navigator.clipboard?.writeText(newCode)}>
              {tt("copyCode")}
            </button>
          </div>
        )}
        <div className="border-t border-stone-100 pt-4">
          <button className="btn-ghost w-full text-sm" onClick={resetDemo} disabled={busy === "reset"}>
            {tt("resetDemo")}
          </button>
        </div>
      </section>

      {notice && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{notice}</p>}

      <CarePlanEditor cycles={cycles} lang={lang} onSaved={load} />

      <section className="space-y-3">
        <h2 className="font-medium">{tt("cyclesTitle")}</h2>
        {!cycles.length && <p className="card text-center text-stone-500">{tt("noCycles")}</p>}
        {cycles.map((c) => (
          <div key={c.code} className="card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span dir="ltr" className="font-mono text-lg text-ink">{c.code}</span>
              <span
                className={`rounded-full px-3 py-1 text-xs ${
                  c.status === "active" ? "bg-sage-100 text-sage-700" : "bg-stone-200 text-stone-600"
                }`}
              >
                {c.status === "active" ? tt("active") : tt("closed")}
              </span>
            </div>
            <p className="text-xs text-stone-500">
              {tt("started")} {fmtDate(lang, c.startedAt)} · {tt("ends")} {fmtDate(lang, c.endsAt)} · {tt("daysLogged")}{" "}
              {c.checkInDays} · {tt("entriesCount")} {c.entryCount}
              {c.reportSentAt && ` · ${tt("sentOn", { date: fmtDate(lang, c.reportSentAt) })}`}
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href={`/doctor/report/${c.code}?lang=${lang}`} className="btn-ghost text-sm">
                {tt("viewReport")}
              </Link>
              <button
                className="btn-ghost text-sm"
                disabled={busy === c.code || c.status !== "active"}
                onClick={() => demo(c.code, "simulate")}
              >
                {tt("simulate")}
              </button>
              <button
                className="btn-ghost text-sm"
                disabled={busy === c.code || c.status !== "active"}
                onClick={() => demo(c.code, "close")}
              >
                {tt("closeCycle")}
              </button>
            </div>
          </div>
        ))}
      </section>

      <footer className="space-y-2 pt-4 text-center text-sm">
        <div>
          <Link href="/doctor/usage" className="text-stone-500 underline underline-offset-4 hover:text-sage-700">
            API usage and cost
          </Link>
        </div>
        <Link href={`/?lang=${lang}`} className="text-stone-500 underline underline-offset-4 hover:text-sage-700">
          {tt("patientPortal")}
        </Link>
      </footer>
    </main>
  );
}
