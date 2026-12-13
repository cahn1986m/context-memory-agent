"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter } from "next/navigation";
import { LangToggle } from "@/components/LangToggle";
import { useLang } from "@/lib/useLang";
import { t, errText, type Key } from "@/lib/i18n";

export default function EntryPage() {
  return (
    <Suspense fallback={null}>
      <EntryInner />
    </Suspense>
  );
}

function EntryInner() {
  const router = useRouter();
  const [lang] = useLang();
  const tt = (k: Key) => t(lang, k);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await fetch("/api/patient/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    setLoading(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(errText(lang, data.error, "signInFailed"));
      return;
    }
    router.push(`/patient?lang=${lang}`);
  }

  // زر الديمو: ينشئ دورة تجريبية لـ 30 يوماً ويسجّل الدخول بها مباشرة
  async function loadDemo() {
    setError(null);
    setDemoBusy(true);
    const res = await fetch("/api/demo/quick", { method: "POST" });
    setDemoBusy(false);
    if (!res.ok) {
      setError(tt("resetFailed"));
      return;
    }
    router.push(`/doctor?lang=${lang}&demo=1`);
  }

  return (
    <main className="flex min-h-[80vh] flex-col justify-center gap-8">
      <div className="flex justify-end">
        <LangToggle lang={lang} />
      </div>

      <header className="text-center">
        <h1 className="text-2xl font-semibold text-sage-700">{tt("enterTitle")}</h1>
        <p className="mt-1 text-sm text-stone-500">{tt("appTagline")}</p>
        <p className="mt-2 text-stone-600">{tt("enterSubtitle")}</p>
        <p className="mt-1 text-sm text-stone-500">{tt("entryPortals")}</p>
      </header>

      <section className="card space-y-3 border-sage-300 bg-sage-50/60 text-center">
        <p className="text-sm text-stone-700">{tt("demoHint")}</p>
        <button className="btn-primary w-full py-3 text-base" onClick={loadDemo} disabled={demoBusy}>
          {demoBusy ? tt("demoLoading") : tt("demoButton")}
        </button>
      </section>

      <form onSubmit={signIn} className="card space-y-4">
        <label className="block">
          <span className="mb-2 block text-sm text-stone-600">{tt("referralCode")}</span>
          <input
            className="input text-center font-mono text-lg tracking-widest"
            placeholder="CM-XXXX-XXXX"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="off"
            dir="ltr"
            required
          />
        </label>
        {error && <p className="rounded-xl bg-rose-50 px-4 py-2 text-sm text-rose-700">{error}</p>}
        <button type="submit" className="btn-ghost w-full" disabled={loading}>
          {loading ? tt("signingIn") : tt("signIn")}
        </button>
      </form>

      <footer className="text-center text-sm text-stone-500">
        <Link href={`/doctor?lang=${lang}`} className="underline underline-offset-4 hover:text-sage-700">
          {tt("doctorPortal")}
        </Link>
      </footer>
    </main>
  );
}
