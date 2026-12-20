"use client";

import { Suspense, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { VoiceButton } from "@/components/VoiceButton";
import { LangToggle } from "@/components/LangToggle";
import { InstallButton, PushCard } from "@/components/AppSetup";
import { useLang } from "@/lib/useLang";
import { t, errText, type Key, type Lang } from "@/lib/i18n";
import { hasVoiceFor, speakText, stopSpeaking } from "@/lib/speech";
import { sentenceFor, summarize } from "@/lib/summary";
import { FOCUS_ROUNDS, REACTION_MAX_MS, REACTION_MIN_MS } from "@/lib/focus";
import { formatRemind } from "@/lib/remindTime";
import { todayPlan, dayTally, eveningMessage, planSpeech, type PlanTask } from "@/lib/daycycle";
import { uaeDayStart, uaeHour } from "@/lib/day";
import { catName } from "@/lib/askIntent";
import { agoText as lifeAgo, sentimentLabel as sentimentLabelUi } from "@/lib/life";

// واجهة المريض: مساعد يومي حر للحسابات والمهام والملاحظات. لا درجات ولا اختبارات ولا مؤشرات
type Entry = {
  id: string;
  dayIndex: number;
  text: string;
  source: string;
  kind: "task" | "note";
  done: boolean;
  task: string | null;
  person: string | null;
  timing: string | null;
  remindAt: string | null;
  hasAudio: boolean;
  createdAt: string;
};
type Tx = {
  id: string;
  dayIndex: number;
  kind: "expense" | "income";
  amount: number;
  currency: string | null;
  category: string;
  note: string | null;
  createdAt: string;
};
type Me = {
  consented: boolean;
  sharedAt: string | null;
  demoCode: string | null;
  status: string;
  dayIndex: number;
  totalDays: number;
  daysLeft: number;
  todayCheckIn: { sleep: number; pressure: number } | null;
  plan: { activeModules: string[]; durationDays: number; focusNote: string | null };
  entries: Entry[];
  transactions: Tx[];
};
type Tab = "today" | "log" | "people" | "ask";

/** مهام المستخدم بالشكل الذي تفهمه دوال دورة اليوم */
function planTasks(me: Me): PlanTask[] {
  return me.entries
    .filter((e) => e.kind === "task")
    .map((e) => ({
      id: e.id,
      text: e.text,
      done: e.done,
      remindAt: e.remindAt ? new Date(e.remindAt) : null,
      createdAt: new Date(e.createdAt),
    }));
}

/** مصروف اليوم بالدرهم (من بداية يوم الإمارات) */
function spentTodayAed(me: Me, now: Date): number {
  const start = uaeDayStart(now).getTime();
  return me.transactions
    .filter((x) => x.kind === "expense" && (!x.currency || x.currency === "AED") && new Date(x.createdAt).getTime() >= start)
    .reduce((a, x) => a + x.amount, 0);
}

const JSON_HEADERS = { "Content-Type": "application/json" };
/** تفريغ الصوت عبر /api/transcribe. يعيد null عند الفشل أو عند fallback فيعمل التعرف في المتصفح */
/** يرجع النص، أو رمز الخطأ من الخادم (مثل نقص المفتاح) ليعرضه الزر بوضوح */
async function transcribeAudio(
  blob: Blob,
  mime: string,
  lang: Lang,
): Promise<{ text: string | null; error: string | null; voiceId: string | null; voice: string | null }> {
  const ext = mime.includes("ogg") ? "ogg" : mime.includes("mp4") ? "m4a" : mime.includes("wav") ? "wav" : "webm";
  const form = new FormData();
  form.append("audio", new File([blob], `note.${ext}`, { type: mime }));
  form.append("lang", lang);
  try {
    const res = await fetch("/api/transcribe", { method: "POST", body: form });
    const d = await res.json().catch(() => ({}));
    const voiceId = typeof d.voiceId === "string" ? d.voiceId : null;
    const voice = typeof d.voice === "string" ? d.voice : null;
    if (typeof d.text === "string" && d.text.trim()) return { text: d.text.trim(), error: null, voiceId, voice };
    return { text: null, error: typeof d.error === "string" ? d.error : "errTranscribeFailed", voiceId: null, voice: null };
  } catch {
    return { text: null, error: "errTranscribeFailed", voiceId: null, voice: null };
  }
}

const LangCtx = createContext<Lang>("en");

/** الترجمة والتنسيق داخل المكونات الفرعية */
function useT() {
  const lang = useContext(LangCtx);
  const tt = (key: Key, vars?: Record<string, string | number>) => t(lang, key, vars);
  const locale = lang === "ar" ? "ar" : "en-US";
  const fmt = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: 2 });
  const time = (iso: string) => new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  return { lang, tt, fmt, time };
}

export default function PatientPage() {
  return (
    <Suspense fallback={null}>
      <PatientInner />
    </Suspense>
  );
}

function PatientInner() {
  const router = useRouter();
  const [lang] = useLang();
  const tt = (k: Key, vars?: Record<string, string | number>) => t(lang, k, vars);
  const [me, setMe] = useState<Me | null>(null);
  const [tab, setTab] = useState<Tab>("today");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await fetch("/api/patient/me", { cache: "no-store" });
    if (res.status === 401) {
      router.replace(`/?lang=${lang}`);
      return;
    }
    setMe(await res.json());
    setLoading(false);
  }, [router, lang]);

  useEffect(() => {
    load();
  }, [load]);

  async function accept() {
    await fetch("/api/patient/consent", { method: "POST" });
    load();
  }

  async function logout() {
    stopSpeaking();
    await fetch("/api/patient/login", { method: "DELETE" });
    router.replace(`/?lang=${lang}`);
  }

  let body: React.ReactNode;
  if (loading || !me) {
    body = <p className="py-20 text-center text-stone-500">{tt("loading")}</p>;
  } else if (!me.consented) {
    body = <Welcome onAccept={accept} />;
  } else {
    const closed = me.status !== "active";
    const tabs: [Tab, string][] = [
      ["today", tt("tabHome")],
      ["log", tt("tabLog")],
      ["people", tt("tabPeople")],
      ["ask", tt("tabAsk")],
    ];
    body = (
      <main className="space-y-5">
        <header className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold text-sage-700">{tt("appName")}</h1>
            <p className="text-sm text-stone-500">
              {closed
                ? tt("cycleEnded")
                : tt("dayOfDays", { day: me.dayIndex, total: me.totalDays, left: me.daysLeft })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <LangToggle lang={lang} />
            <button onClick={logout} className="btn-ghost px-3 text-xs">{tt("signOut")}</button>
          </div>
        </header>

        <nav className="flex gap-2 rounded-2xl bg-stone-100 p-1">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex-1 rounded-xl px-3 py-3 text-base transition ${
                tab === key ? "bg-white text-sage-700 shadow-sm" : "text-stone-600 hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {!closed && tab === "today" && <InstallButton lang={lang} />}

        {closed ? (
          <section className="card text-center text-stone-600">{tt("cycleEndedMsg")}</section>
        ) : tab === "today" ? (
          <HomeTab me={me} onSaved={load} />
        ) : tab === "log" ? (
          <LogTab me={me} onSaved={load} />
        ) : tab === "people" ? (
          <PeopleTab />
        ) : (
          <AskTab />
        )}
      </main>
    );
  }

  return <LangCtx.Provider value={lang}>{body}</LangCtx.Provider>;
}

function Welcome({ onAccept }: { onAccept: () => void }) {
  const { lang, tt } = useT();
  return (
    <main className="card space-y-6 py-10 text-center">
      <div className="flex justify-end">
        <LangToggle lang={lang} />
      </div>
      <h1 className="text-xl font-semibold text-sage-700">{tt("welcomeTitle")}</h1>
      <ul className="list-disc space-y-3 ps-6 text-start leading-relaxed text-stone-700">
        <li>{tt("welcomeP1")}</li>
        <li>{tt("welcomeP2")}</li>
        <li>{tt("welcomeP3")}</li>
      </ul>
      <button className="btn-primary px-8" onClick={onAccept}>
        {tt("startNow")}
      </button>
    </main>
  );
}

type FocusPhase = "idle" | "wait" | "go" | "done";

/**
 * فحص التفاعل السريع (اختياري): 5 جولات، تنتظر الدائرة اللون الأخضر بفاصل عشوائي 1 إلى 3 ثوانٍ.
 * لا تُعرض أي درجة للمريض. تُرسل الأرقام الثلاثة فقط للحفظ.
 */
function FocusCard({ onSaved }: { onSaved: () => void }) {
  const { lang, tt } = useT();
  const [phase, setPhase] = useState<FocusPhase>("idle");
  const [round, setRound] = useState(0);
  const [tooSoon, setTooSoon] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const goAtRef = useRef(0);
  const reactionsRef = useRef<number[]>([]);
  const falseRef = useRef(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  function scheduleGo() {
    setPhase("wait");
    timerRef.current = window.setTimeout(() => {
      goAtRef.current = performance.now();
      setPhase("go");
    }, 1000 + Math.random() * 2000);
  }

  function start() {
    reactionsRef.current = [];
    falseRef.current = 0;
    setRound(0);
    setTooSoon(false);
    setErr(null);
    scheduleGo();
  }

  async function finish() {
    setPhase("idle");
    const res = await fetch("/api/patient/focus", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ reactions: reactionsRef.current, falseStarts: falseRef.current }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setErr(errText(lang, d.error, "saveFailed"));
      return;
    }
    setPhase("done");
    onSaved();
  }

  function falseStart() {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    falseRef.current += 1;
    setTooSoon(true);
    scheduleGo();
  }

  function press() {
    if (phase === "wait") {
      falseStart();
      return;
    }
    if (phase !== "go") return;
    const rt = performance.now() - goAtRef.current;
    // لمسة قبل أي استجابة بشرية ممكنة تُحسب ضغطة متسرعة
    if (rt < REACTION_MIN_MS) {
      falseStart();
      return;
    }
    reactionsRef.current = [...reactionsRef.current, Math.round(Math.min(rt, REACTION_MAX_MS))];
    setTooSoon(false);
    if (reactionsRef.current.length >= FOCUS_ROUNDS) {
      finish();
    } else {
      setRound(reactionsRef.current.length);
      scheduleGo();
    }
  }

  return (
    <section className="card space-y-4">
      <div>
        <h2 className="font-medium">{tt("focusTitle")}</h2>
        <p className="text-sm text-stone-500">{tt("focusHelp")}</p>
      </div>

      {phase === "idle" && (
        <button className="btn-ghost" onClick={start}>
          {tt("focusStart")}
        </button>
      )}

      {phase === "done" && (
        <div className="flex items-center gap-3">
          <p className="text-sm text-sage-700">{tt("focusDone")}</p>
          <button className="btn-ghost text-sm" onClick={start}>
            {tt("focusRestart")}
          </button>
        </div>
      )}

      {(phase === "wait" || phase === "go") && (
        <div className="space-y-3">
          <p className="text-center text-xs text-stone-500">{tt("focusRound", { n: Math.min(round + 1, FOCUS_ROUNDS) })}</p>
          <button
            type="button"
            onPointerDown={press}
            className={`mx-auto flex h-40 w-40 select-none items-center justify-center rounded-full text-lg font-semibold transition ${
              phase === "go" ? "bg-emerald-500 text-white" : "bg-stone-200 text-stone-600"
            }`}
          >
            {phase === "go" ? tt("focusGo") : tt("focusWait")}
          </button>
          {tooSoon && <p className="text-center text-sm text-amber-700">{tt("focusTooSoon")}</p>}
        </div>
      )}

      {err && <p className="text-sm text-rose-700">{err}</p>}
    </section>
  );
}

const BREATH_PHASE_MS = 5000;
const BREATH_TOTAL_MS = 20000;

/** تمرين التنفس المنتظم: 20 ثانية، شهيق 5 ثوانٍ وزفير 5 ثوانٍ مرتين. يُحفظ الإكمال فقط */
function BreathingCard({ onSaved }: { onSaved: () => void }) {
  const { lang, tt } = useT();
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const startRef = useRef(0);
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    };
  }, []);

  async function finish() {
    const res = await fetch("/api/patient/breathing", { method: "POST" });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setErr(errText(lang, d.error, "saveFailed"));
      return;
    }
    setDone(true);
    onSaved();
  }

  function tick() {
    const ms = Math.min(BREATH_TOTAL_MS, performance.now() - startRef.current);
    setElapsed(ms);
    if (ms >= BREATH_TOTAL_MS) {
      setRunning(false);
      finish();
      return;
    }
    frameRef.current = requestAnimationFrame(tick);
  }

  function start() {
    setErr(null);
    setDone(false);
    setElapsed(0);
    setRunning(true);
    startRef.current = performance.now();
    frameRef.current = requestAnimationFrame(tick);
  }

  const inhale = Math.floor(elapsed / BREATH_PHASE_MS) % 2 === 0;

  return (
    <section className="card space-y-4">
      <div>
        <h2 className="font-medium">{tt("breathTitle")}</h2>
        <p className="text-sm text-stone-500">{tt("breathHelp")}</p>
      </div>

      {!running && !done && (
        <button className="btn-ghost" onClick={start}>
          {tt("breathStart")}
        </button>
      )}

      {running && (
        <div className="flex flex-col items-center gap-3">
          <div
            className="flex h-40 w-40 items-center justify-center rounded-full bg-sage-200 text-sm font-semibold text-sage-700"
            style={{ transform: `scale(${inhale ? 1.2 : 0.85})`, transition: "transform 1s linear" }}
          >
            {tt(inhale ? "breathIn" : "breathOut")}
          </div>
          <p className="text-xs text-stone-500">{Math.ceil((BREATH_TOTAL_MS - elapsed) / 1000)} s</p>
        </div>
      )}

      {done && (
        <div className="flex items-center gap-3">
          <p className="text-sm text-sage-700">{tt("breathDone")}</p>
          <button className="btn-ghost text-sm" onClick={start}>
            {tt("breathRestart")}
          </button>
        </div>
      )}

      {err && <p className="text-sm text-rose-700">{err}</p>}
    </section>
  );
}

/** خطة المتابعة الموصوفة: تعرض التمارين التفاعلية التي فعّلها الطبيب فقط، والإدخال الصوتي والنصي يبقى متاحاً دائماً */
function PlanCard({ me, onSaved }: { me: Me; onSaved: () => void }) {
  const { tt } = useT();
  const has = (m: string) => me.plan.activeModules.includes(m);
  const note = me.plan.focusNote;
  if (!has("focus_15s") && !has("breathing_20s") && !has("voice_journal") && !note) return null;

  return (
    <div className="space-y-4">
      <section className="card space-y-2">
        <h2 className="font-medium text-sage-700">{tt("planTitle")}</h2>
        <p className="text-sm text-stone-500">{tt("planHelp")}</p>
        {note && <p className="rounded-lg bg-sage-50 px-3 py-2 text-sm text-ink">{note}</p>}
      </section>
      {has("focus_15s") && <FocusCard onSaved={onSaved} />}
      {has("breathing_20s") && <BreathingCard onSaved={onSaved} />}
      {has("voice_journal") && <p className="text-sm text-sage-700">{tt("planVoiceHint")}</p>}
    </div>
  );
}

type HomeSection = "today" | "money" | "tasks";

/** الإدخال في الأعلى دائماً، والباقي مقسّم إلى أقسام لتقليل الطول العمودي */
function HomeTab({ me, onSaved }: { me: Me; onSaved: () => void }) {
  const { lang, tt } = useT();
  const [section, setSection] = useState<HomeSection>("today");
  const router = useRouter();
  const params = useSearchParams();
  // جواب سؤال المسا: يُفعَّل من إشعار المسا (?plan=tomorrow) أو من زر "جاوب بصوتك"
  const [forTomorrow, setForTomorrow] = useState(false);
  const [evening, setEvening] = useState(false);
  useEffect(() => {
    const h = uaeHour(new Date());
    setEvening(h >= 18 || h < 3);
    if (params.get("plan") === "tomorrow") setForTomorrow(true);
    if (params.get("plan") || params.get("view")) router.replace("/patient");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const sections: [HomeSection, string][] = [
    ["today", tt("secToday")],
    ["money", tt("secMoney")],
    ["tasks", tt("secTasks")],
  ];

  return (
    <div className="space-y-6">
      {(evening || forTomorrow) && (
        <EveningCard me={me} active={forTomorrow} onAnswer={() => setForTomorrow(true)} onCancel={() => setForTomorrow(false)} />
      )}
      <SmartInput onSaved={onSaved} forTomorrow={forTomorrow} onTomorrowSaved={() => setForTomorrow(false)} />
      {!evening && <DayPlanCard me={me} />}
      <PushCard lang={lang} />

      <nav className="flex gap-2 rounded-2xl bg-stone-100 p-1">
        {sections.map(([key, label]) => (
          <button
            key={key}
            onClick={() => setSection(key)}
            className={`flex-1 rounded-xl px-3 py-2 text-sm transition ${
              section === key ? "bg-white text-sage-700 shadow-sm" : "text-stone-600 hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {section === "today" && (
        <div className="space-y-6">
          <CheckInRow me={me} onSaved={onSaved} />
          <PlanCard me={me} onSaved={onSaved} />
          <RemindersCard me={me} onSaved={onSaved} />
        </div>
      )}
      {section === "money" && <MoneyCard me={me} onSaved={onSaved} />}
      {section === "tasks" && <TasksCard me={me} onSaved={onSaved} />}

      <CheckMemoryCard me={me} onSaved={onSaved} />
    </div>
  );
}

/** "طمّني على ذاكرتي": زر صغير بآخر الصفحة، بيبعت نمط الذاكرة للطبيب بلا أي كلمة من الملاحظات */
function CheckMemoryCard({ me, onSaved }: { me: Me; onSaved: () => void }) {
  const { lang, tt } = useT();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState<string | null>(me.sharedAt);
  useEffect(() => setSentAt(me.sharedAt), [me.sharedAt]);

  async function send() {
    if (!window.confirm(tt("checkConfirm"))) return;
    setBusy(true);
    setErr(null);
    const res = await fetch("/api/patient/share", { method: "POST" }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setErr(tt("checkFailed"));
      return;
    }
    const d = await res.json().catch(() => ({}));
    setSentAt(typeof d.sharedAt === "string" ? d.sharedAt : new Date().toISOString());
    onSaved();
  }

  const when = sentAt
    ? new Date(sentAt).toLocaleString(lang === "ar" ? "ar" : "en-US", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : null;
  return (
    <section className="rounded-2xl border border-stone-200 bg-white/70 p-4 text-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="text-stone-600">{tt("checkBody")}</p>
        <button className="btn-ghost shrink-0 px-3 py-2 text-sm" onClick={send} disabled={busy}>
          🩺 {tt("checkButton")}
        </button>
      </div>
      {when && (
        <p className="mt-2 text-xs text-sage-700">
          ✓ {tt("checkSent", { date: when })}
          {me.demoCode && (
            <>
              {" · "}
              <a className="underline underline-offset-2" href={`/doctor/report/${me.demoCode}?lang=${lang}`}>
                {tt("checkSeeDoctor")}
              </a>
            </>
          )}
        </p>
      )}
      {err && <p className="mt-2 text-xs text-rose-700">{err}</p>}
    </section>
  );
}

type LifeMentionView = { what: string; saidBy: string | null; sentiment: string; createdAt: string };
type LifeItemView = {
  id: string;
  kind: string;
  name: string;
  role: string | null;
  sentiment: string;
  wish: boolean;
  lastAt: string;
  mentions: LifeMentionView[];
};
type PeopleFilter = "all" | "person" | "place" | "wish";

/** ناسي وأماكني: ملف صغير لكل شخص ومكان انذكر بالملاحظات */
function PeopleTab() {
  const { lang, tt } = useT();
  const [items, setItems] = useState<LifeItemView[] | null>(null);
  const [filter, setFilter] = useState<PeopleFilter>("all");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/patient/life", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => alive && setItems(Array.isArray(d.items) ? d.items : []))
      .catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, []);

  async function forget(id: string) {
    if (!window.confirm(tt("peopleForgetConfirm"))) return;
    setItems((prev) => (prev ?? []).filter((x) => x.id !== id));
    await fetch(`/api/patient/life/${id}`, { method: "DELETE" }).catch(() => null);
  }

  const now = Date.now();
  const ago = (iso: string) => lifeAgo(new Date(iso), new Date(now), lang);
  const shown = (items ?? []).filter((it) =>
    filter === "all" ? true : filter === "wish" ? it.wish : filter === "person" ? it.kind === "person" : it.kind !== "person",
  );
  const filters: [PeopleFilter, string][] = [
    ["all", tt("peopleAll")],
    ["person", tt("peoplePersons")],
    ["place", tt("peoplePlaces")],
    ["wish", tt("peopleWishes")],
  ];
  const tone = (s: string) =>
    s === "good" ? "bg-sage-100 text-sage-700" : s === "bad" ? "bg-rose-100 text-rose-700" : s === "mixed" ? "bg-amber-100 text-amber-800" : "";
  const icon = (k: string) => (k === "person" ? "👤" : k === "service" ? "🛠️" : "📍");

  return (
    <div className="space-y-4">
      <section className="card space-y-2">
        <h2 className="font-medium text-sage-700">{tt("peopleTitle")}</h2>
        <p className="text-sm text-stone-500">{tt("peopleHelp")}</p>
      </section>
      <nav className="flex gap-2 rounded-2xl bg-stone-100 p-1">
        {filters.map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`flex-1 rounded-xl px-2 py-2 text-sm transition ${filter === key ? "bg-white text-sage-700 shadow-sm" : "text-stone-600 hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </nav>
      {items === null ? (
        <p className="py-10 text-center text-stone-500">{tt("loading")}</p>
      ) : items.length === 0 ? (
        <p className="card text-sm text-stone-500">{tt("peopleEmpty")}</p>
      ) : shown.length === 0 ? (
        <p className="card text-sm text-stone-500">{tt("peopleNoMatch")}</p>
      ) : (
        <ul className="space-y-3">
          {shown.map((it) => {
            const label = sentimentLabelUi(it.sentiment, lang);
            const isOpen = open === it.id;
            const list = isOpen ? it.mentions : it.mentions.slice(0, 2);
            return (
              <li key={it.id} className="card space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-lg">{icon(it.kind)}</span>
                  <span className="font-medium text-ink">{it.name}</span>
                  {it.role && <span className="text-sm text-stone-500">· {it.role}</span>}
                  {label && <span className={`rounded-full px-2 py-0.5 text-xs ${tone(it.sentiment)}`}>{label}</span>}
                  {it.wish && <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs text-sky-800">⭐ {tt("peopleWish")}</span>}
                  <span className="ms-auto text-xs text-stone-400">{ago(it.lastAt)}</span>
                </div>
                <ul className="space-y-1 text-sm text-stone-700">
                  {list.map((m, i) => (
                    <li key={i} className="flex gap-2">
                      <span className={m.sentiment === "bad" ? "text-rose-600" : m.sentiment === "good" ? "text-sage-600" : "text-stone-400"}>•</span>
                      <span className="min-w-0 flex-1">
                        {m.what}
                        {m.saidBy && <span className="text-stone-500"> · {lang === "ar" ? `حسب ${m.saidBy}` : `${m.saidBy} said`}</span>}
                        <span className="text-xs text-stone-400"> · {ago(m.createdAt)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="flex items-center gap-4 text-xs">
                  {it.mentions.length > 2 && (
                    <button className="text-sage-700 underline underline-offset-2" onClick={() => setOpen(isOpen ? null : it.id)}>
                      {isOpen ? tt("dismiss") : tt("peopleTimes", { n: it.mentions.length })}
                    </button>
                  )}
                  <button className="ms-auto text-rose-700 underline underline-offset-2" onClick={() => forget(it.id)}>
                    {tt("peopleForget")}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** خطة اليوم: مهام اليوم المفتوحة بأوقاتها ومصروف اليوم، مع زر "اسمعها" (ينفع بالسيارة) */
function DayPlanCard({ me }: { me: Me }) {
  const { lang, tt, fmt } = useT();
  const [speaking, setSpeaking] = useState(false);
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), [me]);
  useEffect(() => () => stopSpeaking(), []);
  if (!now) return null;
  const plan = todayPlan(planTasks(me), now).map((x) => ({
    id: x.id,
    text: x.text,
    when: x.remindAt ? formatRemind(x.remindAt, now, lang) : null,
  }));
  const spent = spentTodayAed(me, now);

  function listen() {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    speakText(planSpeech(lang, plan, spent), lang, () => setSpeaking(false));
  }

  return (
    <section className="card space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-medium text-sage-700">{tt("planCardTitle")}</h2>
        <button className="btn-ghost shrink-0 px-4 text-sm" onClick={listen}>
          {speaking ? tt("stop") : `🔊 ${tt("listenPlan")}`}
        </button>
      </div>
      {plan.length === 0 ? (
        <p className="text-sm text-stone-500">{tt("planCardEmpty")}</p>
      ) : (
        <ol className="space-y-2">
          {plan.slice(0, 8).map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-stone-50 px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 text-ink">{p.text}</span>
              {p.when && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-800">⏰ {p.when}</span>}
            </li>
          ))}
        </ol>
      )}
      {spent > 0 && <p className="text-xs text-stone-500">{tt("spentTodayLine", { n: fmt(spent) })}</p>}
    </section>
  );
}

/** سؤال المسا: حصيلة اليوم و"شو خطتك لبكرا؟". الجواب بالصوت يصير مهام وتذكيرات لبكرا */
function EveningCard({
  me,
  active,
  onAnswer,
  onCancel,
}: {
  me: Me;
  active: boolean;
  onAnswer: () => void;
  onCancel: () => void;
}) {
  const { lang, tt } = useT();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), [me]);
  if (!now) return null;
  const msg = eveningMessage(lang, dayTally(planTasks(me), now), spentTodayAed(me, now));
  return (
    <section className={`card space-y-3 ${active ? "border-2 border-sage-300 bg-sage-50" : ""}`}>
      <h2 className="font-medium text-sage-700">🌙 {tt("eveningTitle")}</h2>
      <p className="text-base text-ink">{msg.body}</p>
      {active ? (
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-sage-700">{tt("tomorrowMode")}</p>
          <button className="text-xs text-stone-500 underline underline-offset-2" onClick={onCancel}>
            {tt("cancelTomorrow")}
          </button>
        </div>
      ) : (
        <button className="btn-primary w-full" onClick={onAnswer}>
          🎙️ {tt("eveningAnswer")}
        </button>
      )}
    </section>
  );
}

type ResultVia = "stt" | "typed";
type ResultItem = {
  id: string;
  type: "entry" | "transaction";
  kind: string;
  text: string | null;
  amount: number | null;
  currency: string | null;
  category: string | null;
  person: string | null;
  timing: string | null;
};
type SaveResult = { text: string; rawTranscript: string | null; items: ResultItem[]; via: ResultVia; reply: string | null; life: string[] };

/** بطاقة النتيجة بعد الحفظ: النص المعتمد، والتصنيف، والتفاصيل، مع تصحيح سريع أو حذف */
function ResultCard({ result, onDismiss, onSaved }: { result: SaveResult; onDismiss: () => void; onSaved: () => void }) {
  const { lang, tt, fmt } = useT();
  const [items, setItems] = useState(result.items);
  const [err, setErr] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  useEffect(() => {
    setItems(result.items);
  }, [result]);

  const viaLabel = result.via === "stt" ? tt("viaStt") : tt("viaTyped");
  // أول سطر من الرد = شو انحفظ، والباقي = تذكير لحاله عن شخص أو مكان معروف
  const [replyHead, ...recall] = (result.reply ?? "").split("\n").filter(Boolean);
  const urlOf = (it: ResultItem) => (it.type === "entry" ? `/api/patient/entries/${it.id}` : `/api/patient/transactions/${it.id}`);

  function labelOf(it: ResultItem) {
    if (it.type === "entry") return it.kind === "task" ? tt("task") : tt("note");
    return it.kind === "expense" ? tt("expense") : tt("incomeLabel");
  }

  function toggleLabelOf(it: ResultItem) {
    if (it.type === "transaction") return tt("switchType");
    return it.kind === "task" ? tt("toNote") : tt("toTask");
  }

  function detailOf(it: ResultItem) {
    if (it.type === "entry") return [it.person, it.timing].filter(Boolean).join(" · ");
    const amount = it.amount !== null ? `${fmt(it.amount)}${it.currency ? ` ${it.currency}` : ""}` : "";
    return [amount, catName(it.category, lang)].filter(Boolean).join(" · ");
  }

  async function toggleKind(it: ResultItem) {
    const next =
      it.type === "entry"
        ? it.kind === "task" ? "note" : "task"
        : it.kind === "expense" ? "income" : "expense";
    setErr(null);
    const res = await fetch(urlOf(it), { method: "PATCH", headers: JSON_HEADERS, body: JSON.stringify({ kind: next }) });
    if (!res.ok) {
      setErr(tt("saveFailed"));
      return;
    }
    setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, kind: next } : x)));
    onSaved();
  }

  // تصحيح سريع لنص البند: الملاحظة/المهمة تحفظ text، والحركة المالية تحفظ note
  async function saveEdit(it: ResultItem) {
    const value = draft.trim();
    if (value.length < 2) return;
    setErr(null);
    const body = it.type === "entry" ? { text: value } : { note: value };
    const res = await fetch(urlOf(it), { method: "PATCH", headers: JSON_HEADERS, body: JSON.stringify(body) });
    if (!res.ok) {
      setErr(tt("saveFailed"));
      return;
    }
    setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, text: value } : x)));
    setEditingId(null);
    onSaved();
  }

  async function remove(it: ResultItem) {
    setErr(null);
    const res = await fetch(urlOf(it), { method: "DELETE" });
    if (!res.ok) {
      setErr(tt("saveFailed"));
      return;
    }
    setItems((prev) => prev.filter((x) => x.id !== it.id));
    onSaved();
  }

  return (
    <div className="space-y-3 rounded-xl border-2 border-sage-300 bg-sage-50 p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-base font-semibold text-sage-700">✓ {replyHead ?? tt("savedResult")}</p>
          <p className="text-xs text-stone-500">{viaLabel}</p>
        </div>
        <button className="text-xs text-stone-500 hover:text-ink" onClick={onDismiss}>
          {tt("dismiss")}
        </button>
      </div>
      {recall.map((line) => (
        <p key={line} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          💡 {line}
        </p>
      ))}
      {result.life.length > 0 && (
        <p className="text-xs text-stone-500">{tt("lifeSavedTo", { names: result.life.join(lang === "ar" ? "، " : ", ") })}</p>
      )}
      {result.rawTranscript && result.rawTranscript !== result.text && (
        <p className="text-xs text-stone-500">
          {tt("rawTranscript")}: <span className="italic text-stone-600">{result.rawTranscript}</span>
        </p>
      )}
      <p className="rounded-lg bg-white px-3 py-2 text-sm text-ink">
        <span className="text-xs text-stone-500">{tt("finalText")}: </span>
        {result.text}
      </p>
      <ul className="space-y-2">
        {items.map((it) => (
          <li key={it.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm">
            <span className="rounded-full bg-sage-100 px-2 py-0.5 text-xs text-sage-700">{labelOf(it)}</span>
            {editingId === it.id ? (
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <input
                  className="input min-w-0 flex-1 py-1"
                  value={draft}
                  maxLength={2000}
                  onChange={(e) => setDraft(e.target.value)}
                />
                <button onClick={() => saveEdit(it)} className="text-xs text-sage-700 underline underline-offset-2">
                  {tt("saveItem")}
                </button>
                <button onClick={() => setEditingId(null)} className="text-xs text-stone-500 underline underline-offset-2">
                  {tt("cancelItem")}
                </button>
              </span>
            ) : (
              <>
                <span className="min-w-0 flex-1 text-stone-700">{it.text}</span>
                {detailOf(it) && <span className="text-xs text-stone-500">{detailOf(it)}</span>}
                <button
                  onClick={() => {
                    setEditingId(it.id);
                    setDraft(it.text ?? "");
                  }}
                  className="text-xs text-sage-700 underline underline-offset-2"
                >
                  {tt("editItem")}
                </button>
              </>
            )}
            <span className="ms-auto flex items-center gap-3">
              <button onClick={() => toggleKind(it)} className="text-xs text-sage-700 underline underline-offset-2">
                {toggleLabelOf(it)}
              </button>
              <button onClick={() => remove(it)} className="text-xs text-rose-700 underline underline-offset-2">
                {tt("deleteItem")}
              </button>
            </span>
          </li>
        ))}
      </ul>
      {err && <p className="text-xs text-rose-700">{err}</p>}
    </div>
  );
}

function SmartInput({
  onSaved,
  forTomorrow = false,
  onTomorrowSaved,
}: {
  onSaved: () => void;
  forTomorrow?: boolean;
  onTomorrowSaved?: () => void;
}) {
  const { lang, tt } = useT();
  const [text, setText] = useState("");
  const [source, setSource] = useState<"text" | "voice">("text");
  const [audio, setAudio] = useState<{ blob: Blob; mime: string; voiceId?: string | null; voice?: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const textRef = useRef("");
  const sourceRef = useRef<"text" | "voice">("text"); // مصدر النص اللي بالمربع هلأ
  const baseRef = useRef("");        // النص المكتوب قبل بدء التسجيل
  const [transcribing, setTranscribing] = useState(false);
  const [result, setResult] = useState<SaveResult | null>(null);
  useEffect(() => {
    textRef.current = text;
  }, [text]);
  useEffect(() => {
    sourceRef.current = source;
  }, [source]);

  // بعد إيقاف التسجيل: التفريغ حصرياً عبر Groq Whisper. عند النجاح نرسل مباشرة،
  // وعند الفشل (بدون مفتاح، أو صوت قصير/غير واضح، أو خطأ شبكة) نعرض رسالة واضحة ونترك الكتابة اليدوية
  async function handleRecording(blob: Blob, mime: string) {
    setMsg(null);
    setTranscribing(true);
    try {
      const { text: transcript, error, voiceId, voice } = await transcribeAudio(blob, mime, lang);
      if (!transcript) {
        setAudio(null);
        setMsg({ ok: false, text: errText(lang, error, "transcribeFailed") });
        return;
      }
      const merged = [baseRef.current.trim(), transcript].filter(Boolean).join(" ");
      setText(merged);
      setSource("voice");
      setAudio({ blob, mime, voiceId, voice });
      await send(merged, "voice", { blob, mime, voiceId, voice }, "stt", transcript);
    } catch {
      setAudio(null);
      setMsg({ ok: false, text: tt("transcribeFailed") });
    } finally {
      setTranscribing(false);
    }
  }

  // الإرسال: الزر يعود لحالته دائماً (نجاح أو فشل أو انقطاع)
  async function send(
    value: string,
    src: "text" | "voice",
    rec: { blob: Blob; mime: string; voiceId?: string | null; voice?: string | null } | null,
    via: ResultVia,
    raw: string | null = null,
  ) {
    setBusy(true);
    setMsg(null);
    try {
      let res: Response;
      if (rec) {
        const form = new FormData();
        form.append("text", value);
        form.append("source", src);
        form.append("lang", lang);
        if (forTomorrow) form.append("plan", "tomorrow");
        if (raw) form.append("raw", raw);
        if (rec.voiceId) form.append("voiceId", rec.voiceId);
        if (rec.voice) form.append("voice", rec.voice);
        const ext = rec.mime.includes("ogg") ? "ogg" : rec.mime.includes("mp4") ? "m4a" : "webm";
        form.append("audio", new File([rec.blob], `note.${ext}`, { type: rec.mime }));
        res = await fetch("/api/patient/capture", { method: "POST", body: form });
      } else {
        res = await fetch("/api/patient/capture", {
          method: "POST",
          headers: JSON_HEADERS,
          body: JSON.stringify({ text: value, source: src, lang, plan: forTomorrow ? "tomorrow" : undefined }),
        });
      }
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMsg({ ok: false, text: errText(lang, d.error, "saveFailed") });
        return;
      }
      setResult({
        text: d.result?.text ?? value,
        rawTranscript: d.result?.rawTranscript ?? null,
        items: d.result?.items ?? [],
        via,
        reply: typeof d.reply === "string" ? d.reply : null,
        life: Array.isArray(d.result?.life) ? d.result.life : [],
      });
      if (forTomorrow) onTomorrowSaved?.();
      // نمسح المربع بس إذا لسا فيه نفس النص اللي انحفظ،
      // حتى ما نمسح تسجيل جديد بلّش قبل ما يخلص حفظ اللي قبله
      if (textRef.current === value) {
        setText("");
        setSource("text");
        setAudio(null);
      }
      onSaved();
    } catch {
      setMsg({ ok: false, text: tt("saveFailed") });
    } finally {
      setBusy(false);
    }
  }

  function submit() {
    return send(text, source, audio, audio ? "stt" : "typed");
  }

  const canSend = !busy && !transcribing && (text.trim().length >= 2 || !!audio);

  return (
    <section className="card space-y-5 py-8">
      <VoiceButton
        lang={lang}
        big
        busy={busy || transcribing}
        onStart={() => {
          // منضيف للتسجيل بس النص اللي كتبه المستخدم بإيده.
          // نص تسجيل سابق (محفوظ أو عم ينحفظ) ما بينلزق بالتسجيل الجديد
          baseRef.current = sourceRef.current === "text" ? textRef.current : "";
        }}
        onAudio={(blob, mime) => handleRecording(blob, mime)}
      />
      <p className="text-center text-sm text-stone-500">{tt("addHelp")}</p>
      {transcribing && <p className="animate-pulse text-center text-base text-sage-700">{tt("transcribing")}</p>}
      <div className="flex gap-2">
        <input
          className="input py-3"
          placeholder={tt("typeSentence")}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setSource("text");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && canSend) submit();
          }}
        />
        <button className="btn-primary shrink-0 px-5" onClick={submit} disabled={!canSend}>
          {busy ? tt("adding") : tt("add")}
        </button>
      </div>
      {msg && <p className={`text-sm ${msg.ok ? "text-sage-700" : "text-rose-700"}`}>{msg.text}</p>}
      {result && <ResultCard result={result} onDismiss={() => setResult(null)} onSaved={onSaved} />}
    </section>
  );
}

function CheckInRow({ me, onSaved }: { me: Me; onSaved: () => void }) {
  const { tt } = useT();
  const [sleep, setSleep] = useState<number | null>(me.todayCheckIn?.sleep ?? null);
  const [pressure, setPressure] = useState<number | null>(me.todayCheckIn?.pressure ?? null);

  async function save(next: { sleep: number | null; pressure: number | null }) {
    if (next.sleep === null || next.pressure === null) return;
    await fetch("/api/patient/checkin", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify(next) });
    onSaved();
  }

  const sleepOptions = [
    { value: 3, label: tt("good") },
    { value: 2, label: tt("fair") },
    { value: 1, label: tt("poor") },
  ];
  const pressureOptions = [
    { value: 1, label: tt("low") },
    { value: 2, label: tt("medium") },
    { value: 3, label: tt("high") },
  ];

  return (
    <section className="card grid grid-cols-1 gap-4 py-4 sm:grid-cols-2">
      <MiniChoice
        title={tt("sleepLastNight")}
        options={sleepOptions}
        value={sleep}
        onPick={(v) => {
          setSleep(v);
          save({ sleep: v, pressure });
        }}
      />
      <MiniChoice
        title={tt("workPressureToday")}
        options={pressureOptions}
        value={pressure}
        onPick={(v) => {
          setPressure(v);
          save({ sleep, pressure: v });
        }}
      />
    </section>
  );
}

function MiniChoice<T extends number>({
  title,
  options,
  value,
  onPick,
}: {
  title: string;
  options: { value: T; label: string }[];
  value: number | null;
  onPick: (v: T) => void;
}) {
  return (
    <div>
      <p className="mb-2 text-xs text-stone-500">{title}</p>
      <div className="flex gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            onClick={() => onPick(o.value)}
            className={`flex-1 rounded-xl border px-2 py-2 text-sm transition ${
              value === o.value
                ? "border-sage-500 bg-sage-100 text-sage-700"
                : "border-stone-200 bg-white text-stone-700 hover:border-sage-400"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function MoneyCard({ me, onSaved }: { me: Me; onSaved: () => void }) {
  const { tt, fmt } = useT();
  const today = me.transactions.filter((t) => t.dayIndex === me.dayIndex);
  const expenses = today.filter((t) => t.kind === "expense").reduce((s, t) => s + t.amount, 0);
  const incomes = today.filter((t) => t.kind === "income").reduce((s, t) => s + t.amount, 0);
  const recent = me.transactions.slice(0, 8);

  return (
    <section className="card flex flex-col gap-4">
      <div>
        <h2 className="font-medium text-sage-700">{tt("moneyTitle")}</h2>
        <p className="text-xs text-stone-500">{tt("moneySub")}</p>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <Figure label={tt("expenses")} value={fmt(expenses)} tone="rose" />
        <Figure label={tt("income")} value={fmt(incomes)} tone="sage" />
        <Figure label={tt("net")} value={fmt(incomes - expenses)} tone="stone" />
      </div>

      <ul className="flex-1 space-y-2">
        {recent.length === 0 && <li className="text-sm text-stone-500">{tt("noTransactions")}</li>}
        {recent.map((t) => (
          <TxRow key={t.id} tx={t} onSaved={onSaved} />
        ))}
      </ul>
    </section>
  );
}

function Figure({ label, value, tone }: { label: string; value: string; tone: "rose" | "sage" | "stone" }) {
  const color = tone === "rose" ? "text-rose-700" : tone === "sage" ? "text-sage-700" : "text-ink";
  return (
    <div className="rounded-xl bg-stone-50 px-2 py-3">
      <p className="text-xs text-stone-500">{label}</p>
      <p className={`mt-1 text-lg font-semibold ${color}`}>{value}</p>
    </div>
  );
}

function TxRow({ tx, onSaved }: { tx: Tx; onSaved: () => void }) {
  const { lang, tt, fmt } = useT();
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState(String(tx.amount));

  async function patch(data: Record<string, unknown>) {
    await fetch(`/api/patient/transactions/${tx.id}`, { method: "PATCH", headers: JSON_HEADERS, body: JSON.stringify(data) });
    onSaved();
  }

  const [gone, setGone] = useState(false);

  async function remove() {
    setGone(true);
    const res = await fetch(`/api/patient/transactions/${tx.id}`, { method: "DELETE" }).catch(() => null);
    if (!res || !res.ok) setGone(false);
    onSaved();
  }

  const isExpense = tx.kind === "expense";
  if (gone) return null;

  return (
    <li className="flex items-center gap-2 rounded-xl bg-stone-50 px-3 py-2 text-sm">
      <button
        onClick={() => patch({ kind: isExpense ? "income" : "expense" })}
        className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${
          isExpense ? "bg-rose-100 text-rose-700" : "bg-sage-100 text-sage-700"
        }`}
        title={tt("switchType")}
      >
        {isExpense ? tt("expense") : tt("incomeLabel")}
      </button>
      <span className="flex-1 truncate text-stone-600">{catName(tx.category, lang)}</span>
      {editing ? (
        <input
          autoFocus
          dir="ltr"
          inputMode="decimal"
          className="w-24 rounded-lg border border-stone-300 px-2 py-1 text-end"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          onBlur={() => {
            setEditing(false);
            const n = Number(amount);
            if (Number.isFinite(n) && n > 0 && n !== tx.amount) patch({ amount: n });
            else setAmount(String(tx.amount));
          }}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        />
      ) : (
        <button onClick={() => setEditing(true)} className="font-semibold text-ink" title={tt("editAmount")}>
          {fmt(tx.amount)}
        </button>
      )}
      <button onClick={remove} className="text-stone-400 hover:text-rose-600" title={tt("deleteItem")}>
        ✕
      </button>
    </li>
  );
}

/** التذكيرات والمهام المفتوحة عبر الدورة: تعليم كمكتملة، أو تعديل، أو حذف. تظهر داخل التطبيق فقط */
function RemindersCard({ me, onSaved }: { me: Me; onSaved: () => void }) {
  const { tt } = useT();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [err, setErr] = useState<string | null>(null);
  // ما انحذف أو انعلّم كمنجز يختفي فوراً، قبل ما توصل القائمة الجديدة من الخادم
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const hide = (id: string, on: boolean) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  // الأقرب أولاً: حسب اليوم، ثم حسب وقت الإضافة
  const open = me.entries
    .filter((e) => e.kind === "task" && !e.done && !hidden.has(e.id))
    .sort((a, b) => a.dayIndex - b.dayIndex || a.createdAt.localeCompare(b.createdAt));

  async function patch(id: string, body: Record<string, unknown>): Promise<boolean> {
    setErr(null);
    const res = await fetch(`/api/patient/entries/${id}`, {
      method: "PATCH",
      headers: JSON_HEADERS,
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      setErr(tt("saveFailed"));
      return false;
    }
    onSaved();
    return true;
  }

  async function remove(id: string) {
    setErr(null);
    hide(id, true);
    const res = await fetch(`/api/patient/entries/${id}`, { method: "DELETE" }).catch(() => null);
    if (!res || !res.ok) {
      hide(id, false);
      setErr(tt("saveFailed"));
      return;
    }
    onSaved();
  }

  async function saveEdit(id: string) {
    const v = draft.trim();
    if (v.length < 2) return;
    if (await patch(id, { text: v })) setEditing(null);
  }

  return (
    <section className="card space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-medium text-sage-700">{tt("remindersTitle")}</h2>
          <p className="text-xs text-stone-500">{tt("remindersHint")}</p>
        </div>
        <span className="rounded-full bg-sage-100 px-2.5 py-0.5 text-xs text-sage-700">{open.length}</span>
      </div>

      {open.length === 0 ? (
        <p className="text-sm text-stone-500">{tt("noReminders")}</p>
      ) : (
        <ul className="space-y-2">
          {open.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-stone-50 px-3 py-2 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-sage-600"
                checked={false}
                onChange={async () => {
                  hide(e.id, true);
                  if (!(await patch(e.id, { done: true }))) hide(e.id, false);
                }}
                title={tt("markDone")}
              />
              {editing === e.id ? (
                <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  <input
                    className="input min-w-0 flex-1 py-1"
                    value={draft}
                    maxLength={2000}
                    onChange={(ev) => setDraft(ev.target.value)}
                  />
                  <button onClick={() => saveEdit(e.id)} className="text-xs text-sage-700 underline underline-offset-2">
                    {tt("saveItem")}
                  </button>
                  <button onClick={() => setEditing(null)} className="text-xs text-stone-500 underline underline-offset-2">
                    {tt("cancelItem")}
                  </button>
                </span>
              ) : (
                <>
                  <span className="min-w-0 flex-1 text-ink">{e.text}</span>
                  {e.timing && (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-800">{e.timing}</span>
                  )}
                  <span className="text-xs text-stone-400">{tt("dayLabel", { day: e.dayIndex })}</span>
                  <span className="ms-auto flex items-center gap-3">
                    <button
                      onClick={() => {
                        setEditing(e.id);
                        setDraft(e.text);
                      }}
                      className="text-xs text-sage-700 underline underline-offset-2"
                    >
                      {tt("editItem")}
                    </button>
                    <button onClick={() => remove(e.id)} className="text-xs text-rose-700 underline underline-offset-2">
                      {tt("deleteItem")}
                    </button>
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {err && <p className="text-xs text-rose-700">{err}</p>}
    </section>
  );
}

function TasksCard({ me, onSaved }: { me: Me; onSaved: () => void }) {
  const { lang, tt } = useT();
  const [quick, setQuick] = useState("");
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const todays = me.entries.filter((e) => e.dayIndex === me.dayIndex);
  const tasks = todays.filter((e) => e.kind === "task");
  const notes = todays.filter((e) => e.kind === "note");
  const doneCount = tasks.filter((x) => x.done).length;

  async function addTask() {
    if (quick.trim().length < 2) return;
    setBusy(true);
    await fetch("/api/patient/entries", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ text: quick, source: "text", kind: "task" }),
    });
    setBusy(false);
    setQuick("");
    onSaved();
  }

  async function toggleDone(e: Entry) {
    await fetch(`/api/patient/entries/${e.id}`, {
      method: "PATCH",
      headers: JSON_HEADERS,
      body: JSON.stringify({ done: !e.done }),
    });
    onSaved();
  }

  async function toggleKind(e: Entry) {
    await fetch(`/api/patient/entries/${e.id}`, {
      method: "PATCH",
      headers: JSON_HEADERS,
      body: JSON.stringify({ kind: e.kind === "task" ? "note" : "task" }),
    });
    onSaved();
  }

  function listen() {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const sentences = [
      tt("summaryIntro"),
      tasks.length ? tt("summaryTasks", { n: tasks.length, done: doneCount }) : tt("summaryNoTasks"),
      ...tasks.map((x) => `${x.done ? tt("summaryDone") : tt("summaryTodo")}: ${x.text}.`),
      notes.length ? summarize(notes, tt("summaryNotes"), lang) : "",
    ].filter(Boolean);
    setSpeaking(true);
    speakText(sentences.join(" "), lang, () => setSpeaking(false));
  }

  return (
    <section className="card flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-medium text-sage-700">{tt("tasksTitle")}</h2>
          <p className="text-xs text-stone-500">
            {tasks.length ? tt("tasksDone", { done: doneCount, total: tasks.length }) : tt("noTasksYet")}
          </p>
        </div>
        <button className="btn-ghost shrink-0 text-sm" onClick={listen}>
          {speaking ? tt("stop") : tt("listenSummary")}
        </button>
      </div>

      <div className="flex gap-2">
        <input
          className="input"
          placeholder={tt("quickTask")}
          value={quick}
          onChange={(e) => setQuick(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addTask()}
        />
        <button className="btn-ghost shrink-0" onClick={addTask} disabled={busy || quick.trim().length < 2}>
          {tt("add")}
        </button>
      </div>

      <ul className="flex-1 space-y-2">
        {tasks.length === 0 && notes.length === 0 && <li className="text-sm text-stone-500">{tt("noEntriesToday")}</li>}
        {tasks.map((x) => (
          <li key={x.id} className="flex items-center gap-3 rounded-xl bg-stone-50 px-3 py-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 accent-sage-600"
              checked={x.done}
              onChange={() => toggleDone(x)}
              title={tt("taskDone")}
            />
            <span className={`flex-1 ${x.done ? "text-stone-400 line-through" : "text-ink"}`}>{x.text}</span>
            <button onClick={() => toggleKind(x)} className="text-xs text-stone-400 hover:text-sage-700">
              {tt("toNote")}
            </button>
          </li>
        ))}
        {notes.map((n) => (
          <li key={n.id} className="flex items-center gap-3 rounded-xl border border-dashed border-stone-200 px-3 py-2 text-sm">
            <span className="flex-1 text-stone-600">{n.text}</span>
            <button onClick={() => toggleKind(n)} className="text-xs text-stone-400 hover:text-sage-700">
              {tt("toTask")}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function LogTab({ me, onSaved }: { me: Me; onSaved: () => void }) {
  const { lang, tt, fmt, time } = useT();
  const [q, setQ] = useState("");
  const [playing, setPlaying] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (hasVoiceFor(lang) === false) setNotice(t(lang, "noVoiceNotice"));
    return () => {
      stopSpeaking();
      audioRef.current?.pause();
    };
  }, [lang]);

  const query = q.trim();
  const entries = useMemo(
    () => me.entries.filter((e) => !query || e.text.includes(query)),
    [me.entries, query],
  );
  const txs = useMemo(
    () => me.transactions.filter((x) => !query || (x.note ?? "").includes(query) || x.category.includes(query) || catName(x.category, lang).includes(query)),
    [me.transactions, query],
  );

  function stopAll() {
    stopSpeaking();
    audioRef.current?.pause();
    setPlaying(null);
  }

  function readText(key: string, text: string) {
    stopAll();
    setNotice(null);
    setPlaying(key);
    speakText(text, lang, () => setPlaying(null));
  }

  function playRecording(e: Entry) {
    stopAll();
    const a = new Audio(`/api/patient/audio/${e.id}`);
    audioRef.current = a;
    setPlaying(e.id);
    a.onended = () => setPlaying(null);
    a.onerror = () => {
      setPlaying(null);
      setNotice(tt("playFailed"));
    };
    a.play().catch(() => setPlaying(null));
  }

  async function removeEntry(id: string) {
    setRemoved((prev) => new Set(prev).add(id));
    const res = await fetch(`/api/patient/entries/${id}`, { method: "DELETE" }).catch(() => null);
    if (!res || !res.ok)
      setRemoved((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    onSaved();
  }

  return (
    <div className="space-y-4">
      <section className="card space-y-3">
        <h2 className="font-medium">{tt("searchTitle")}</h2>
        <input
          className="input"
          placeholder={tt("searchPlaceholder")}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {notice && <p className="text-sm text-amber-700">{notice}</p>}
      </section>

      {txs.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-medium text-stone-600">{tt("financialEntries")}</h3>
          <ul className="space-y-2">
            {txs.map((x) => (
              <li key={x.id} className="card flex items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="text-ink">{x.note}</p>
                  <p className="text-xs text-stone-500">
                    {tt("dayLabel", { day: x.dayIndex })} ·{" "}
                    {x.kind === "expense" ? tt("expense") : tt("incomeLabel")} · {catName(x.category, lang)}
                  </p>
                </div>
                <span className="font-semibold">{fmt(x.amount)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <h3 className="text-sm font-medium text-stone-600">{tt("tasksAndNotes")}</h3>
        {entries.length === 0 && <p className="card text-center text-stone-500">{tt("noResults")}</p>}
        <ul className="space-y-3">
          {entries.filter((e) => !removed.has(e.id)).map((e) => (
            <li key={e.id} className="card space-y-3">
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>
                  {tt("dayLabel", { day: e.dayIndex })} · {time(e.createdAt)}
                </span>
                <span>
                  {e.kind === "task"
                    ? e.done
                      ? tt("taskDone")
                      : tt("task")
                    : e.hasAudio || e.source === "voice"
                      ? tt("recording")
                      : tt("note")}
                </span>
              </div>
              <p className="leading-relaxed text-ink">{e.text}</p>
              <div className="flex flex-wrap gap-2">
                {playing === e.id ? (
                  <button className="btn-ghost text-sm" onClick={stopAll}>{tt("stop")}</button>
                ) : (
                  <>
                    {e.hasAudio && (
                      <button className="btn-primary text-sm" onClick={() => playRecording(e)} disabled={!!playing}>
                        {tt("playRecording")}
                      </button>
                    )}
                    <button
                      className="btn-ghost text-sm"
                      onClick={() => readText(e.id, sentenceFor(e, lang))}
                      disabled={!!playing}
                    >
                      {tt("readAloud")}
                    </button>
                  </>
                )}
                <button className="btn-ghost text-sm" onClick={() => removeEntry(e.id)}>{tt("deleteItem")}</button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

type AskItem = { id?: string; dayIndex: number; label?: string; text: string; createdAt: string };

function AskTab() {
  const { lang, tt } = useT();
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<{ answer: string; items: AskItem[]; from?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(q: string) {
    if (!q.trim()) return;
    setBusy(true);
    setError(null);
    stopSpeaking();
    setSpeaking(false);
    const res = await fetch("/api/patient/ask", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ question: q, lang }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) {
      setResult(await res.json());
    } else {
      const d = res ? await res.json().catch(() => ({})) : {};
      setError(errText(lang, d.error, "errAskEmpty"));
    }
  }

  function ask(e: React.FormEvent) {
    e.preventDefault();
    run(question);
  }

  // اسأل بصوتك: نفرّغ الصوت ونسأل فوراً
  async function handleRecording(blob: Blob, mime: string) {
    setError(null);
    setTranscribing(true);
    const { text, error: err } = await transcribeAudio(blob, mime, lang);
    setTranscribing(false);
    if (!text) {
      setError(errText(lang, err, "transcribeFailed"));
      return;
    }
    setQuestion(text);
    run(text);
  }

  function listen() {
    if (!result) return;
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const ok = speakText(result.answer, lang, () => setSpeaking(false));
    setSpeaking(ok);
  }

  return (
    <div className="space-y-4">
      <form onSubmit={ask} className="card space-y-4">
        <h2 className="font-medium">{tt("askTitle")}</h2>
        <p className="text-sm text-stone-500">{tt("askHelp")}</p>
        <div className="flex items-center gap-3">
          <input
            className="input flex-1"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={tt("askPlaceholder")}
          />
          <VoiceButton lang={lang} busy={busy || transcribing} onAudio={handleRecording} />
        </div>
        {error && <p className="text-sm text-rose-700">{error}</p>}
        <button className="btn-primary w-full" disabled={busy || transcribing || !question.trim()}>
          {busy || transcribing ? tt("searching") : tt("search")}
        </button>
      </form>

      {result && (
        <div className="card space-y-3">
          <div className="flex items-start justify-between gap-3">
            <p className="text-stone-700">{result.answer}</p>
            {hasVoiceFor(lang) !== false && (
              <button type="button" onClick={listen} className="btn-ghost shrink-0 px-3 py-1 text-xs">
                {speaking ? tt("stopListen") : tt("listen")}
              </button>
            )}
          </div>
          {result.items.map((it) => (
            <div key={it.id ?? it.createdAt} className="rounded-xl bg-stone-50 px-4 py-3 text-sm">
              <p className="mb-1 text-xs text-stone-500">{it.label ?? tt("dayLabel", { day: it.dayIndex })}</p>
              {it.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
