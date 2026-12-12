"use client";

import { Suspense, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { VoiceButton } from "@/components/VoiceButton";
import { LangToggle } from "@/components/LangToggle";
import { useLang } from "@/lib/useLang";
import { t, errText, type Key, type Lang } from "@/lib/i18n";
import { hasVoiceFor, speakText, stopSpeaking } from "@/lib/speech";
import { sentenceFor, summarize } from "@/lib/summary";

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
  hasAudio: boolean;
  createdAt: string;
};
type Tx = {
  id: string;
  dayIndex: number;
  kind: "expense" | "income";
  amount: number;
  category: string;
  note: string | null;
  createdAt: string;
};
type Me = {
  consented: boolean;
  status: string;
  dayIndex: number;
  totalDays: number;
  daysLeft: number;
  todayCheckIn: { sleep: number; pressure: number } | null;
  entries: Entry[];
  transactions: Tx[];
};
type Tab = "today" | "log" | "ask";

const JSON_HEADERS = { "Content-Type": "application/json" };
/** تفريغ الصوت عبر /api/transcribe. يعيد null عند الفشل أو عند fallback فيعمل التعرف في المتصفح */
async function transcribeAudio(blob: Blob, mime: string): Promise<string | null> {
  const ext = mime.includes("ogg") ? "ogg" : mime.includes("mp4") ? "m4a" : mime.includes("wav") ? "wav" : "webm";
  const form = new FormData();
  form.append("audio", new File([blob], `note.${ext}`, { type: mime }));
  try {
    const res = await fetch("/api/transcribe", { method: "POST", body: form });
    const d = await res.json().catch(() => ({}));
    return typeof d.text === "string" && d.text.trim() ? d.text.trim() : null;
  } catch {
    return null;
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
      ["ask", tt("tabAsk")],
    ];
    body = (
      <main className="space-y-6">
        <header className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold text-sage-700">{tt("myFollowUp")}</h1>
            <p className="text-sm text-stone-500">
              {closed
                ? tt("cycleEnded")
                : tt("dayOfDays", { day: me.dayIndex, total: me.totalDays, left: me.daysLeft })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <LangToggle lang={lang} />
            <button onClick={logout} className="btn-ghost">{tt("signOut")}</button>
          </div>
        </header>

        <nav className="flex gap-2 rounded-2xl bg-stone-100 p-1">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex-1 rounded-xl px-3 py-2 text-sm transition ${
                tab === key ? "bg-white text-sage-700 shadow-sm" : "text-stone-600 hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {closed ? (
          <section className="card text-center text-stone-600">{tt("cycleEndedMsg")}</section>
        ) : tab === "today" ? (
          <HomeTab me={me} onSaved={load} />
        ) : tab === "log" ? (
          <LogTab me={me} onSaved={load} />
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
      <div className="space-y-4 text-start leading-loose text-stone-700">
        <p>{tt("welcomeP1")}</p>
        <p>{tt("welcomeP2")}</p>
        <p>{tt("welcomeP3")}</p>
        <p>{tt("welcomeP4")}</p>
      </div>
      <button className="btn-primary px-8" onClick={onAccept}>
        {tt("startNow")}
      </button>
    </main>
  );
}

function HomeTab({ me, onSaved }: { me: Me; onSaved: () => void }) {
  return (
    <div className="space-y-6">
      <SmartInput onSaved={onSaved} />
      <CheckInRow me={me} onSaved={onSaved} />

      {/* بطاقتان متساويتان في العرض والارتفاع */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:items-stretch">
        <MoneyCard me={me} onSaved={onSaved} />
        <TasksCard me={me} onSaved={onSaved} />
      </div>
    </div>
  );
}

function SmartInput({ onSaved }: { onSaved: () => void }) {
  const { lang, tt } = useT();
  const [text, setText] = useState("");
  const [source, setSource] = useState<"text" | "voice">("text");
  const [audio, setAudio] = useState<{ blob: Blob; mime: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const textRef = useRef("");
  const baseRef = useRef("");        // النص المكتوب قبل بدء التسجيل
  const fallbackRef = useRef("");    // نص Web Speech للتسجيل الحالي (احتياط صامت، لا يُعرض أثناء الكلام)
  const [transcribing, setTranscribing] = useState(false);
  useEffect(() => {
    textRef.current = text;
  }, [text]);

  // بعد إيقاف التسجيل: نفرّغ الصوت. إن عاد نص نرسله مباشرة إلى Claude، وإلا يبقى نص المتصفح في الحقل
  async function handleRecording(blob: Blob, mime: string) {
    setAudio({ blob, mime });
    setTranscribing(true);
    try {
      const groq = await transcribeAudio(blob, mime);
      if (groq) {
        // النص الدقيق من Groq مع ما كُتب يدوياً قبل التسجيل، ثم إرسال مباشر
        const merged = [baseRef.current.trim(), groq].filter(Boolean).join(" ");
        setText(merged);
        setSource("voice");
        await send(merged, "voice", { blob, mime });
      } else {
        // احتياط: نقل نص المتصفح إلى الحقل ليعدّله المستخدم ويرسله يدوياً
        const fallback = [baseRef.current.trim(), fallbackRef.current.trim()].filter(Boolean).join(" ");
        setText(fallback);
        setSource("voice");
      }
    } finally {
      setTranscribing(false);
    }
  }

  async function send(text: string, source: "text" | "voice", audio: { blob: Blob; mime: string } | null) {
    setBusy(true);
    setMsg(null);
    let res: Response;
    if (audio) {
      const form = new FormData();
      form.append("text", text);
      form.append("source", source);
      const ext = audio.mime.includes("ogg") ? "ogg" : audio.mime.includes("mp4") ? "m4a" : "webm";
      form.append("audio", new File([audio.blob], `note.${ext}`, { type: audio.mime }));
      res = await fetch("/api/patient/capture", { method: "POST", body: form });
    } else {
      res = await fetch("/api/patient/capture", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ text, source }),
      });
    }
    setBusy(false);

    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setMsg({ ok: false, text: errText(lang, d.error, "saveFailed") });
      return;
    }
    const d = await res.json();
    const parts = (d.created as { label: string }[]).map((c) => c.label);
    setMsg({ ok: true, text: `${tt("savedPrefix")}${parts.join(" + ")}` });
    setText("");
    setSource("text");
    setAudio(null);
    onSaved();
  }

  function submit() {
    return send(text, source, audio);
  }

  const canSend = !busy && !transcribing && (text.trim().length >= 2 || !!audio);

  return (
    <section className="card space-y-4">
      <div>
        <h2 className="font-medium">{tt("addTitle")}</h2>
        <p className="text-sm text-stone-500">{tt("addHelp")}</p>
      </div>
      <div className="flex flex-wrap items-start gap-3">
        <VoiceButton
          lang={lang}
          onStart={() => {
            baseRef.current = textRef.current;
            fallbackRef.current = "";
          }}
          onText={(s) => {
            // لا نكتب في الحقل أثناء التسجيل، فقط نحتفظ بالنص الاحتياطي
            fallbackRef.current = [fallbackRef.current, s].filter(Boolean).join(" ");
          }}
          onAudio={(blob, mime) => handleRecording(blob, mime)}
        />
      </div>
      {audio && <p className="text-sm text-sage-700">{tt("audioAttached")}</p>}
      {transcribing && <p className="animate-pulse text-sm text-sage-700">{tt("transcribing")}</p>}
      <div className="flex gap-2">
        <input
          className="input"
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
        <button className="btn-primary shrink-0" onClick={submit} disabled={!canSend}>
          {busy ? tt("adding") : tt("add")}
        </button>
      </div>
      {msg && <p className={`text-sm ${msg.ok ? "text-sage-700" : "text-rose-700"}`}>{msg.text}</p>}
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
  const { tt, fmt } = useT();
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState(String(tx.amount));

  async function patch(data: Record<string, unknown>) {
    await fetch(`/api/patient/transactions/${tx.id}`, { method: "PATCH", headers: JSON_HEADERS, body: JSON.stringify(data) });
    onSaved();
  }

  async function remove() {
    await fetch(`/api/patient/transactions/${tx.id}`, { method: "DELETE" });
    onSaved();
  }

  const isExpense = tx.kind === "expense";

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
      <span className="flex-1 truncate text-stone-600">{tx.category}</span>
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
    () => me.transactions.filter((x) => !query || (x.note ?? "").includes(query) || x.category.includes(query)),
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
    await fetch(`/api/patient/entries/${id}`, { method: "DELETE" });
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
                    {x.kind === "expense" ? tt("expense") : tt("incomeLabel")} · {x.category}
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
          {entries.map((e) => (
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
                    : e.hasAudio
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

type AskItem = { dayIndex: number; text: string; createdAt: string };

function AskTab() {
  const { lang, tt } = useT();
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<{ answer: string; items: AskItem[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/patient/ask", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ question }),
    });
    setBusy(false);
    if (res.ok) {
      setResult(await res.json());
    } else {
      const d = await res.json().catch(() => ({}));
      setError(errText(lang, d.error, "errAskEmpty"));
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={ask} className="card space-y-4">
        <h2 className="font-medium">{tt("askTitle")}</h2>
        <p className="text-sm text-stone-500">{tt("askHelp")}</p>
        <input
          className="input"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={tt("askPlaceholder")}
        />
        {error && <p className="text-sm text-rose-700">{error}</p>}
        <button className="btn-primary w-full" disabled={busy || !question.trim()}>
          {busy ? tt("searching") : tt("search")}
        </button>
      </form>

      {result && (
        <div className="card space-y-3">
          <p className="text-stone-700">{result.answer}</p>
          {result.items.map((it) => (
            <div key={it.createdAt} className="rounded-xl bg-stone-50 px-4 py-3 text-sm">
              <p className="mb-1 text-xs text-stone-500">{tt("dayLabel", { day: it.dayIndex })}</p>
              {it.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
