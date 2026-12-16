"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LangToggle } from "@/components/LangToggle";
import { isStandalone } from "@/components/AppSetup";
import { useLang } from "@/lib/useLang";
import { t, errText, type Key } from "@/lib/i18n";

/**
 * شاشة الدخول. للمستخدم: الكود فقط. على /demo (للحكام والزوار): زر الديمو ورابط بوابة الطبيب كمان.
 */
export function EntryScreen({ judge = false }: { judge?: boolean }) {
  return (
    <Suspense fallback={null}>
      <EntryInner judge={judge} />
    </Suspense>
  );
}

function EntryInner({ judge }: { judge: boolean }) {
  const router = useRouter();
  const [lang] = useLang();
  const tt = (k: Key) => t(lang, k);
  const [code, setCode] = useState("");
  // الخطوة الثانية بعد الكود: اختيار رقم سري أول مرة، أو إدخاله
  const [step, setStep] = useState<"code" | "setPin" | "pin">("code");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [resetAt, setResetAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  // الديمو وبوابة الطبيب يظهران فقط على /demo، وأبداً من أيقونة التطبيق على الهاتف
  const [appMode, setAppMode] = useState(false);
  useEffect(() => setAppMode(isStandalone()), []);
  const showJudge = judge && !appMode;

  // رابط شخصي فيه الكود (?code=CM-...): نعبّي الكود وننتقل لخطوة الرقم السري مباشرة،
  // لأن نسخ الكود من واتساب صعب على الهاتف
  const params = useSearchParams();
  useEffect(() => {
    const fromLink = (params.get("code") ?? "").trim().toUpperCase();
    if (!/^CM-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(fromLink)) return;
    setCode(fromLink);
    let cancelled = false;
    (async () => {
      setLoading(true);
      const res = await fetch("/api/patient/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: fromLink }),
      }).catch(() => null);
      if (cancelled) return;
      setLoading(false);
      const data = res ? await res.json().catch(() => ({})) : {};
      if (res?.ok && (data.step === "setPin" || data.step === "pin")) {
        setStep(data.step);
        setResetAt(data.resetAt ?? null);
      } else if (res?.ok) {
        router.push(`/patient?lang=${lang}`);
      } else {
        setError(errText(lang, data.error, "signInFailed"));
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (step === "setPin") {
      if (!/^\d{4}$/.test(pin)) return setError(tt("errPinFormat"));
      if (pin !== pin2) return setError(tt("pinMismatch"));
    }
    setLoading(true);
    const payload: Record<string, string> = { code };
    if (step === "setPin") payload.newPin = pin;
    if (step === "pin") payload.pin = pin;
    const res = await fetch("/api/patient/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setLoading(false);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (data.error === "errPinWrong") setError(t(lang, "errPinWrongLeft", { n: data.left ?? 0 }));
      else if (data.error === "errPinLocked") setError(t(lang, "errPinLockedFor", { n: data.minutes ?? 15 }));
      else setError(errText(lang, data.error, "signInFailed"));
      setPin("");
      setPin2("");
      return;
    }
    if (data.step === "setPin" || data.step === "pin") {
      setStep(data.step);
      setResetAt(data.resetAt ?? null);
      setPin("");
      setPin2("");
      return;
    }
    router.push(`/patient?lang=${lang}`);
  }

  function backToCode() {
    setStep("code");
    setPin("");
    setPin2("");
    setError(null);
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
        {showJudge && <p className="mt-1 text-sm text-stone-500">{tt("entryPortals")}</p>}
      </header>

      {showJudge && (
      <section className="card space-y-3 border-sage-300 bg-sage-50/60 text-center">
        <p className="text-sm text-stone-700">{tt("demoHint")}</p>
        <button className="btn-primary w-full py-3 text-base" onClick={loadDemo} disabled={demoBusy}>
          {demoBusy ? tt("demoLoading") : tt("demoButton")}
        </button>
      </section>
      )}

      <form onSubmit={signIn} className="card space-y-4">
        {step === "code" ? (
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
        ) : (
          <div className="space-y-3">
            <p className="text-center font-mono text-sm text-stone-500" dir="ltr">{code.trim().toUpperCase()}</p>
            <p className="text-sm text-stone-700">{step === "setPin" ? tt("pinSetHelp") : tt("pinEnterHelp")}</p>
            {step === "setPin" && resetAt && (
              <p className="rounded-xl bg-amber-50 px-4 py-2 text-sm text-amber-900">
                {t(lang, "pinWasReset", { date: new Date(resetAt).toLocaleDateString(lang === "ar" ? "ar" : "en-US") })}
              </p>
            )}
            <label className="block">
              <span className="mb-2 block text-sm text-stone-600">{step === "setPin" ? tt("pinNew") : tt("pinLabel")}</span>
              <input
                className="input text-center font-mono text-2xl tracking-[0.5em]"
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                autoComplete={step === "setPin" ? "new-password" : "current-password"}
                dir="ltr"
                autoFocus
                required
              />
            </label>
            {step === "setPin" && (
              <label className="block">
                <span className="mb-2 block text-sm text-stone-600">{tt("pinRepeat")}</span>
                <input
                  className="input text-center font-mono text-2xl tracking-[0.5em]"
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={4}
                  value={pin2}
                  onChange={(e) => setPin2(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  autoComplete="new-password"
                  dir="ltr"
                  required
                />
              </label>
            )}
            {step === "pin" && <p className="text-xs text-stone-500">{tt("pinForgot")}</p>}
          </div>
        )}
        {error && <p className="rounded-xl bg-rose-50 px-4 py-2 text-sm text-rose-700">{error}</p>}
        <button type="submit" className={step === "code" ? "btn-ghost w-full" : "btn-primary w-full"} disabled={loading}>
          {loading ? tt("signingIn") : step === "setPin" ? tt("pinSave") : step === "pin" ? tt("signIn") : tt("pinNext")}
        </button>
        {step !== "code" && (
          <button type="button" className="w-full text-sm text-stone-500 underline underline-offset-4" onClick={backToCode}>
            {tt("pinOtherCode")}
          </button>
        )}
      </form>

      {showJudge && (
      <footer className="text-center text-sm text-stone-500">
        <Link href={`/doctor?lang=${lang}`} className="underline underline-offset-4 hover:text-sage-700">
          {tt("doctorPortal")}
        </Link>
      </footer>
      )}
    </main>
  );
}
