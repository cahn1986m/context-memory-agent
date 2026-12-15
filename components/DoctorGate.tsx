"use client";

import { Suspense, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LangToggle } from "@/components/LangToggle";
import { useLang } from "@/lib/useLang";
import { t, errText, type Key } from "@/lib/i18n";

/**
 * قفل بوابة الطبيب: كلمة السر تفتح كل المرضى. "افتح الديمو" يفتح ديمو جديداً فقط (للحكام والزوار).
 * needFull: الزائر داخل بعرض الديمو لكن الصفحة تحتاج كلمة السر (صفحة الاستهلاك أو تقرير مريض حقيقي)
 */
export function DoctorGate({ needFull = false }: { needFull?: boolean }) {
  return (
    <Suspense fallback={null}>
      <GateInner needFull={needFull} />
    </Suspense>
  );
}

function GateInner({ needFull }: { needFull: boolean }) {
  const [lang] = useLang();
  const tt = (k: Key) => t(lang, k);
  const router = useRouter();
  const pathname = usePathname();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"pw" | "demo" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function unlock(e: React.FormEvent) {
    e.preventDefault();
    setBusy("pw");
    setError(null);
    const res = await fetch("/api/doctor/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    setBusy(null);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(errText(lang, data.error, "errDoctorWrongPassword"));
      return;
    }
    setPassword("");
    router.refresh();
  }

  async function openDemo() {
    setBusy("demo");
    setError(null);
    const res = await fetch("/api/demo/quick", { method: "POST" });
    setBusy(null);
    if (!res.ok) {
      setError(tt("resetFailed"));
      return;
    }
    if (pathname === "/doctor") router.refresh();
    router.push(`/doctor?lang=${lang}&demo=1`);
  }

  return (
    <main className="flex min-h-[70vh] flex-col justify-center gap-6" dir={lang === "ar" ? "rtl" : "ltr"}>
      <div className="flex justify-end">
        <LangToggle lang={lang} />
      </div>
      <header className="space-y-1 text-center">
        <p className="text-xs font-medium text-sage-600">{tt("appName")}</p>
        <h1 className="text-2xl font-semibold text-sage-700">{needFull ? tt("gateNeedFull") : tt("gateTitle")}</h1>
        <p className="text-sm text-stone-500">{tt("gateBody")}</p>
      </header>

      <form onSubmit={unlock} className="card space-y-4">
        <label className="block">
          <span className="mb-2 block text-sm text-stone-600">{tt("gatePassword")}</span>
          <input
            type="password"
            className="input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            dir="ltr"
            required
          />
        </label>
        {error && <p className="rounded-xl bg-rose-50 px-4 py-2 text-sm text-rose-700">{error}</p>}
        <button type="submit" className="btn-primary w-full" disabled={busy !== null}>
          {busy === "pw" ? tt("loading") : tt("gateUnlock")}
        </button>
      </form>

      {!needFull && (
        <section className="card space-y-3 border-sage-300 bg-sage-50/60 text-center">
          <p className="font-medium text-sage-700">{tt("gateDemoTitle")}</p>
          <p className="text-sm text-stone-600">{tt("gateDemoBody")}</p>
          <button className="btn-ghost w-full" onClick={openDemo} disabled={busy !== null}>
            {busy === "demo" ? tt("demoLoading") : tt("demoButton")}
          </button>
        </section>
      )}
    </main>
  );
}

/** نموذج كلمة السر الصغير، يُستخدم داخل بوابة الطبيب في عرض الديمو */
export function PasswordForm({ lang, onDone }: { lang: "en" | "ar"; onDone: () => void }) {
  const tt = (k: Key) => t(lang, k);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function unlock(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/doctor/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    setBusy(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(errText(lang, data.error, "errDoctorWrongPassword"));
      return;
    }
    setPassword("");
    onDone();
  }
  return (
    <form onSubmit={unlock} className="flex w-full flex-wrap items-center gap-2">
      <input
        type="password"
        className="input flex-1"
        placeholder={tt("gatePassword")}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        autoComplete="current-password"
        dir="ltr"
        required
      />
      <button type="submit" className="btn-primary text-sm" disabled={busy}>
        {busy ? tt("loading") : tt("gateUnlock")}
      </button>
      {error && <p className="w-full text-sm text-rose-700">{error}</p>}
    </form>
  );
}
