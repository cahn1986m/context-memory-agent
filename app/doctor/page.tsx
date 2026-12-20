"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LangToggle } from "@/components/LangToggle";
import { useLang } from "@/lib/useLang";
import { t, errText, type Key, type Lang } from "@/lib/i18n";
import { PasswordForm } from "@/components/DoctorGate";
import { MODULE_IDS, MODULE_KEYS, PLAN_DURATIONS, type ModuleId } from "@/lib/plan";

type CycleRow = {
  code: string;
  isDemo: boolean;
  status: string;
  startedAt: string;
  endsAt: string;
  closedAt: string | null;
  reportSentAt: string | null;
  sharedAt?: string | null;
  checkInDays: number;
  entryCount: number;
  hasPin?: boolean;
  plan: { activeModules: string[]; durationDays: number; focusNote: string | null };
};

function fmtDate(lang: Lang, iso: string | null) {
  return iso
    ? new Date(iso).toLocaleDateString(lang === "ar" ? "ar" : "en-US", { year: "numeric", month: "short", day: "numeric" })
    : "—";
}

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
                  {c.isDemo ? ` · ${tt("demoBadge")}` : ""}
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
  const params = useSearchParams();
  const [cycles, setCycles] = useState<CycleRow[]>([]);
  const [newCode, setNewCode] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // يظهر بعد تحميل الديمو، سواء من بوابة الدخول (?demo=1) أو من هذه الصفحة
  const [demoReady, setDemoReady] = useState(false);
  // "full" بكلمة السر، "demo" لعرض ديمو هذا المتصفح فقط
  const [access, setAccess] = useState<"full" | "demo" | null>(null);
  // القائمة لا تُعرض فارغة قبل وصولها: "No cycles yet" تظهر فقط بعد تحميل ناجح فعلاً
  const [loadState, setLoadState] = useState<"loading" | "ok" | "error">("loading");
  const isFull = access === "full";
  const [showPw, setShowPw] = useState(false);

  useEffect(() => {
    if (params.get("demo") === "1") setDemoReady(true);
  }, [params]);

  // أول فتحة قد تصادف قاعدة بيانات نائمة: نعيد المحاولة مرتين قبل إظهار الخطأ
  const load = useCallback(async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch("/api/doctor/cycles", { cache: "no-store" });
        if (res.status === 401) {
          window.location.reload();
          return;
        }
        if (res.ok) {
          const data = await res.json();
          setCycles(data.cycles ?? []);
          setAccess(data.access === "full" ? "full" : "demo");
          setLoadState("ok");
          return;
        }
      } catch {
        // نعيد المحاولة
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
    setLoadState((s) => (s === "ok" ? s : "error"));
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

  // الديمو: ينشئ دورة تجريبية جاهزة بخطة وبيانات، ويسجّل دخول المريض بها في هذا المتصفح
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
    setDemoReady(true);
    setNotice(tt("demoCreated", { code: data.code }));
    load();
  }

  // المحاكاة والإغلاق يستبدلان أو ينهيان بيانات المريض، فيُطلب تأكيد قبلهما
  async function cycleAction(code: string, action: "simulate" | "close") {
    const question = action === "simulate" ? tt("simulateConfirm") : tt("closeConfirm");
    if (!window.confirm(question)) return;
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

  async function resetPin(code: string) {
    if (!window.confirm(tt("pinResetConfirm"))) return;
    setBusy(code);
    setNotice(null);
    const res = await fetch(`/api/doctor/cycles/${code}/reset-pin`, { method: "POST" });
    setBusy(null);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setNotice(errText(lang, data.error, "resetFailed"));
      return;
    }
    setNotice(tt("pinResetDone", { code }));
    load();
  }

  async function lockPortal() {
    await fetch("/api/doctor/login", { method: "DELETE" });
    window.location.href = `/doctor?lang=${lang}`;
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
    setDemoReady(true);
    setNotice(tt("resetDone", { code: data.code }));
    load();
  }

  return (
    <main className="space-y-6" dir={lang === "ar" ? "rtl" : "ltr"}>
      <header className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-medium text-sage-600">{tt("appName")}</p>
          <h1 className="text-2xl font-semibold text-sage-700">{tt("doctorTitle")}</h1>
          <p className="text-sm text-stone-500">{tt("doctorSubtitle")}</p>
        </div>
        <LangToggle lang={lang} />
      </header>

      {access === "demo" && (
        <section className="card flex flex-wrap items-center justify-between gap-3 border-amber-200 bg-amber-50/70">
          <p className="text-sm text-amber-900">{tt("docDemoMode")}</p>
          {showPw ? (
            <PasswordForm lang={lang} onDone={() => load()} />
          ) : (
            <button className="btn-ghost text-sm" onClick={() => setShowPw(true)}>
              {tt("docSignInFull")}
            </button>
          )}
        </section>
      )}

      {demoReady && (
        <section className="card flex flex-wrap items-center justify-between gap-3 border-sage-300 bg-sage-50/60">
          <div className="space-y-0.5">
            <p className="font-medium text-sage-700">{tt("demoReadyTitle")}</p>
            <p className="text-sm text-stone-600">{tt("demoReadyBody")}</p>
          </div>
          <Link href={`/patient?lang=${lang}`} className="btn-primary">
            {tt("openPatient")}
          </Link>
        </section>
      )}

      <section className="card space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {isFull && (
            <div className="space-y-2">
              <button className="btn-primary w-full" onClick={createCycle}>
                {tt("createCode")}
              </button>
              <p className="text-xs text-stone-500">{tt("createHint")}</p>
            </div>
          )}
          <div className="space-y-2">
            <button className="btn-ghost w-full" onClick={loadDemo} disabled={busy === "demo"}>
              {busy === "demo" ? tt("demoLoading") : tt("loadDemo")}
            </button>
            <p className="text-xs text-stone-500">{tt("demoHint2")}</p>
          </div>
        </div>

        {newCode && (
          <div className="rounded-xl bg-sage-50 p-4 text-center">
            <p className="text-sm text-stone-600">{tt("patientCode")}</p>
            <p dir="ltr" className="mt-1 font-mono text-2xl tracking-widest text-sage-700">{newCode}</p>
            <button className="btn-ghost mt-3 text-sm" onClick={() => navigator.clipboard?.writeText(newCode)}>
              {tt("copyCode")}
            </button>
          </div>
        )}
      </section>

      {notice && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{notice}</p>}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-medium">{tt("cyclesTitle")}</h2>
          {isFull && (
            <button
              className="text-xs text-stone-500 underline underline-offset-4 hover:text-rose-700"
              onClick={resetDemo}
              disabled={busy === "reset"}
            >
              {tt("resetDemo")}
            </button>
          )}
        </div>
        {loadState === "loading" && !cycles.length && <p className="card text-center text-stone-500">{tt("loading")}</p>}
        {loadState === "error" && !cycles.length && (
          <div className="card space-y-2 text-center">
            <p className="text-sm text-rose-700">{tt("cyclesLoadFailed")}</p>
            <button className="btn-ghost text-sm" onClick={() => { setLoadState("loading"); load(); }}>
              {tt("retry")}
            </button>
          </div>
        )}
        {loadState === "ok" && !cycles.length && <p className="card text-center text-stone-500">{tt("noCycles")}</p>}
        {cycles.map((c) => (
          <div key={c.code} className="card space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span dir="ltr" className="font-mono text-lg text-ink">{c.code}</span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  c.isDemo ? "bg-amber-100 text-amber-800" : "bg-stone-100 text-stone-600"
                }`}
              >
                {c.isDemo ? tt("demoBadge") : tt("patientBadge")}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs ${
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
              {c.sharedAt && ` · 🩺 ${tt("docShared", { date: fmtDate(lang, c.sharedAt) })}`}
            </p>
            {!c.isDemo && (
              <p className="text-xs text-stone-500">{c.hasPin ? tt("pinStatusSet") : tt("pinStatusNone")}</p>
            )}
            <div className="flex flex-wrap gap-2">
              <Link href={`/doctor/report/${c.code}?lang=${lang}`} className="btn-primary text-sm">
                {tt("viewReport")}
              </Link>
              {c.isDemo && (
                <button
                  className="btn-ghost text-sm"
                  disabled={busy === c.code || c.status !== "active"}
                  onClick={() => cycleAction(c.code, "simulate")}
                >
                  {tt("simulate")}
                </button>
              )}
              <button
                className="btn-ghost text-sm"
                disabled={busy === c.code || c.status !== "active"}
                onClick={() => cycleAction(c.code, "close")}
              >
                {tt("closeCycle")}
              </button>
              {!c.isDemo && isFull && c.hasPin && (
                <button className="btn-ghost text-sm" disabled={busy === c.code} onClick={() => resetPin(c.code)}>
                  {tt("pinReset")}
                </button>
              )}
            </div>
          </div>
        ))}
      </section>

      <CarePlanEditor cycles={cycles} lang={lang} onSaved={load} />

      <section className="card space-y-2 bg-sage-50/60">
        <h2 className="text-sm font-medium text-sage-700">{tt("reportExplainTitle")}</h2>
        <ul className="list-disc space-y-1 ps-5 text-sm text-stone-600">
          <li>{tt("reportExplain1")}</li>
          <li>{tt("reportExplain2")}</li>
          <li>{tt("reportExplain3")}</li>
        </ul>
        <p className="text-xs text-stone-500">{tt("reportExplainFoot")}</p>
      </section>

      <footer className="space-y-2 pt-2 text-center text-sm">
        {isFull && (
          <div className="flex flex-wrap justify-center gap-4">
            <Link href={`/doctor/usage?lang=${lang}`} className="text-stone-500 underline underline-offset-4 hover:text-sage-700">
              {tt("uTitle")}
            </Link>
            <Link href={`/doctor/pilot?lang=${lang}`} className="text-stone-500 underline underline-offset-4 hover:text-sage-700">
              {tt("plLink")}
            </Link>
            <button className="text-stone-500 underline underline-offset-4 hover:text-rose-700" onClick={lockPortal}>
              {tt("docLock")}
            </button>
          </div>
        )}
        <Link href={`/?lang=${lang}`} className="text-stone-500 underline underline-offset-4 hover:text-sage-700">
          {tt("patientPortal")}
        </Link>
      </footer>
    </main>
  );
}
