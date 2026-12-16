"use client";

import { useEffect, useState } from "react";
import { t, type Lang } from "@/lib/i18n";

// تجهيز "التطبيق" على الهاتف: زر التثبيت على الشاشة الرئيسية، وتشغيل الإشعارات.

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** يسجّل ملف الخدمة (sw.js) مرة واحدة: يلزم للتثبيت وللإشعارات */
export function RegisterSW() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}

/** زر "ثبّت التطبيق" في كروم أندرويد. لا يظهر إن كان مثبّتاً أو يُفتح من الأيقونة */
export function InstallButton({ lang }: { lang: Lang }) {
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  const [standalone, setStandalone] = useState(true);
  const [hint, setHint] = useState(false);

  useEffect(() => {
    setStandalone(isStandalone());
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as InstallEvent);
    };
    const onInstalled = () => {
      setEvt(null);
      setStandalone(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (standalone) return null;

  async function install() {
    if (!evt) {
      setHint(true);
      return;
    }
    await evt.prompt();
    await evt.userChoice.catch(() => null);
    setEvt(null);
  }

  return (
    <div className="space-y-2">
      <button type="button" onClick={install} className="btn-primary w-full py-3 text-base">
        {t(lang, "installApp")}
      </button>
      {hint && <p className="text-center text-sm text-stone-600">{t(lang, "installHint")}</p>}
    </div>
  );
}

function keyBytes(base64url: string): Uint8Array {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

type PushState = "loading" | "unsupported" | "notReady" | "off" | "blocked" | "on";

/**
 * بطاقة الإشعارات على شاشة المستخدم. قبل التشغيل: بطاقة واضحة بزر واحد.
 * بعد التشغيل: سطر صغير مع إيقاف/تشغيل "سجّل ملاحظتك" وزر تجربة.
 */
export function PushCard({ lang }: { lang: Lang }) {
  const tt = (k: Parameters<typeof t>[1]) => t(lang, k);
  const [state, setState] = useState<PushState>("loading");
  const [key, setKey] = useState<string | null>(null);
  const [nudgesOn, setNudgesOn] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setState("unsupported");
        return;
      }
      const res = await fetch("/api/patient/push", { cache: "no-store" }).catch(() => null);
      const d = res && res.ok ? await res.json() : null;
      if (!d?.key) {
        setState("notReady");
        return;
      }
      setKey(d.key);
      setNudgesOn(d.nudgesOn !== false);
      if (Notification.permission === "denied") {
        setState("blocked");
        return;
      }
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setState(Notification.permission === "granted" && sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  async function subscribe(test: boolean) {
    if (!key) return;
    setBusy(true);
    setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setState(perm === "denied" ? "blocked" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) as BufferSource }));
      const res = await fetch("/api/patient/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON(), lang, test }),
      });
      if (!res.ok) throw new Error("save");
      setState("on");
      if (test) setMsg(tt("notifTestSent"));
    } catch {
      setMsg(tt("notifFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function toggleNudges() {
    const next = !nudgesOn;
    setNudgesOn(next);
    await fetch("/api/patient/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nudgesOn: next }),
    }).catch(() => setNudgesOn(!next));
  }

  if (state === "loading" || state === "unsupported" || state === "notReady") return null;

  if (state === "on") {
    return (
      <section className="card space-y-3 py-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-medium text-sage-700">🔔 {tt("notifOn")}</p>
          <button type="button" onClick={() => subscribe(true)} disabled={busy} className="btn-ghost text-sm">
            {tt("notifTest")}
          </button>
        </div>
        <label className="flex items-center justify-between gap-3 text-sm text-stone-700">
          <span>{tt("notifNudges")}</span>
          <input type="checkbox" className="h-6 w-6 accent-sage-600" checked={nudgesOn} onChange={toggleNudges} />
        </label>
        {msg && <p className="text-sm text-sage-700">{msg}</p>}
      </section>
    );
  }

  return (
    <section className="card space-y-3 border-2 border-sage-400">
      <h2 className="text-base font-semibold text-sage-700">🔔 {tt("notifTitle")}</h2>
      <p className="text-sm text-stone-600">{tt("notifHelp")}</p>
      {state === "blocked" ? (
        <p className="text-sm text-amber-700">{tt("notifBlocked")}</p>
      ) : (
        <button type="button" onClick={() => subscribe(true)} disabled={busy} className="btn-primary w-full py-3 text-base">
          {tt("notifTurnOn")}
        </button>
      )}
      {msg && <p className="text-sm text-rose-700">{msg}</p>}
    </section>
  );
}
