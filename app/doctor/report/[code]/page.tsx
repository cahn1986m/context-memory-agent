import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { buildReport, type GroupRow, type Report } from "@/lib/analytics";
import { PrintButton } from "@/components/PrintButton";
import {
  buildClinical,
  TREND_FROM_DAY,
  BASELINE_DAYS,
  VERDICT_KEYS,
  SPEECH_KINDS,
  SPEECH_MIN,
  VOICE_MIN_SEC,
  VOICE_MIN_CLIP_SEC,
  type Compare,
  type SpeechKind,
} from "@/lib/clinical";
import { parseStored, type Marker } from "@/lib/markers";
import { TrendChart } from "@/components/TrendChart";
import { LangToggle } from "@/components/LangToggle";
import { t, parseLang, type Key, type Lang } from "@/lib/i18n";
import { planAdherence, MODULE_KEYS } from "@/lib/plan";
import { dayIndexOf } from "@/lib/cycle";
import { DoctorGate } from "@/components/DoctorGate";
import { accessFromCookies } from "@/lib/doctorSession";
import { canSeeCycle } from "@/lib/doctorAuth";

export const dynamic = "force-dynamic";

const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)}%`);
const num = (x: number | null, digits = 1) => (x === null ? "—" : x.toFixed(digits));
const pctOf = (n: number) => `${Math.round(n)}%`;
const f0 = (n: number) => String(Math.round(n));
const f1 = (n: number) => n.toFixed(1);
const f2 = (n: number) => n.toFixed(2);

/** مفاتيح المؤشرات إلى نصوص مترجمة */
const MOVED_KEY: Record<string, Key> = {
  activeRate: "mActiveRate",
  taskRate: "mTaskRate",
  notesPerDay: "mNotes",
  itemsPerActive: "mItems",
  reaction: "mReaction",
  variability: "mVariability",
  falseStarts: "mFalse",
  voiceShare: "mVoice",
  speech: "mSpeech",
  voiceRate: "mVoiceRate",
  voicePauses: "mVoicePauses",
  voiceFillers: "mVoiceFillers",
};

const SPEECH_LABEL: Record<SpeechKind, Key> = {
  repeat: "spRepeat",
  wordFinding: "spWord",
  timeConfusion: "spTime",
  trailing: "spTrail",
};

type SpeechRow = { dayIndex: number; method: string; markers: Marker[] };

/** فحوص الكلام للدورة. null إذا لم يكن الجدول موجوداً بعد على الخادم */
async function loadSpeech(cycleId: string): Promise<SpeechRow[] | null> {
  try {
    const rows = await prisma.speechCheck.findMany({
      where: { cycleId },
      orderBy: { createdAt: "asc" },
      select: { dayIndex: true, method: true, markers: true },
    });
    return rows.map((r) => ({ dayIndex: r.dayIndex, method: r.method, markers: parseStored(r.markers) }));
  } catch {
    return null;
  }
}

type VoiceRow = {
  dayIndex: number;
  method: string;
  seconds: number;
  words: number;
  pauses: number;
  pauseSec: number;
  longestPauseSec: number;
  fillers: number;
  note: string | null;
};

/** قياسات الصوت للدورة. null إذا لم يكن الجدول موجوداً بعد على الخادم */
async function loadVoice(cycleId: string): Promise<VoiceRow[] | null> {
  try {
    return await prisma.voiceCheck.findMany({
      where: { cycleId },
      orderBy: { createdAt: "asc" },
      select: {
        dayIndex: true,
        method: true,
        seconds: true,
        words: true,
        pauses: true,
        pauseSec: true,
        longestPauseSec: true,
        fillers: true,
        note: true,
      },
    });
  } catch {
    return null;
  }
}

const RHYTHM_KEY: Record<"morning" | "midday" | "evening" | "late", Key> = {
  morning: "c4Morning",
  midday: "c4Midday",
  evening: "c4Evening",
  late: "c4Late",
};

/** نص التغيّر: % نسبي للأعداد والأزمنة، نقاط للنسب، وفرق مباشر للأرقام الصغيرة */
function changeText(c: Compare, tt: TT, fewKey: Key = "trendFew"): string {
  if (!c.enough) return tt(fewKey);
  if (c.change === null) return "—";
  const sign = c.change > 0 ? "+" : c.change < 0 ? "−" : "";
  const mag = Math.abs(c.change);
  if (c.unit === "pct") return `${sign}${Math.round(mag)}%`;
  if (c.unit === "pts") return `${sign}${Math.round(mag)} ${tt("ptsUnit")}`;
  return `${sign}${mag.toFixed(2)}`;
}

/** صف مقارنة: آخر 7 أيام، ومع المرجع الجاهز: أول أسبوعين والتغيّر */
function CmpTable({
  rows,
  tt,
  showBase,
}: {
  rows: {
    label: string;
    c: Compare;
    fmt: (n: number) => string;
    flag?: boolean;
    /** العدد خلف النسبة بكل فترة، مثل "2 من 7" */
    n?: { base: string; recent: string };
    /** نص العيّنة الصغيرة الخاص بالمؤشر بدل "بيانات قليلة" */
    fewKey?: Key;
  }[];
  tt: TT;
  showBase: boolean;
}) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-stone-200 text-xs text-stone-500">
          <th className="py-2 text-start font-normal">{tt("cColIndicator")}</th>
          {showBase && <th className="py-2 text-center font-normal">{tt("cColBase")}</th>}
          <th className="py-2 text-center font-normal">{tt("cColRecent")}</th>
          {showBase && <th className="py-2 text-center font-normal">{tt("cColChange")}</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const { recent, baseline } = r.c;
          // نلوّن فقط ما تغيّر نحو الأسوأ لهذا المؤشر، والتحسّن يبقى بلا تلوين
          const clear = !!r.flag && r.c.worse;
          return (
            <tr key={r.label} className="border-b border-stone-100">
              <td className="py-2 text-start">{r.label}</td>
              {showBase && (
                <td className="py-2 text-center">
                  {baseline === null ? "—" : r.fmt(baseline)}
                  {r.n && <span className="block text-[11px] text-stone-400">{r.n.base}</span>}
                </td>
              )}
              <td className="py-2 text-center">
                {recent === null ? "—" : r.fmt(recent)}
                {r.n && <span className="block text-[11px] text-stone-400">{r.n.recent}</span>}
              </td>
              {showBase && (
                <td className="py-2 text-center">
                  <span
                    dir="ltr"
                    className={
                      clear
                        ? "rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-900"
                        : r.c.enough
                          ? "text-ink"
                          : "text-xs text-stone-400"
                    }
                    title={clear ? tt("trendWorseMark") : undefined}
                  >
                    {changeText(r.c, tt, r.fewKey)}
                  </span>
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

type TT = (k: Key, v?: Record<string, string | number>) => string;

/** شريط أفقي نسبته من 0 إلى 1 */
function Bar({ label, value }: { label: string; value: number | null }) {
  const w = value === null ? 0 : Math.max(0, Math.min(100, value * 100));
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-ink">{label}</span>
        <span className="font-semibold text-ink">{pct(value)}</span>
      </div>
      <div className="h-3 w-full overflow-hidden rounded-full bg-stone-100">
        <div className="h-full rounded-full bg-sage-500" style={{ width: `${w}%` }} />
      </div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card space-y-4 print:break-inside-avoid">
      <h2 className="font-medium text-sage-700">{title}</h2>
      {children}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-stone-50 px-4 py-3">
      <p className="text-xs text-stone-500">{label}</p>
      <p className="mt-1 text-lg font-semibold text-ink">{value}</p>
    </div>
  );
}

function GroupTable({ rows, labels, tt }: { rows: GroupRow[]; labels: Record<number, string>; tt: TT }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-stone-200 text-xs text-stone-500">
          <th className="py-2 text-start font-normal">{tt("colGroup")}</th>
          <th className="py-2 text-center font-normal">{tt("colDays")}</th>
          <th className="py-2 text-center font-normal">{tt("colItemsDay")}</th>
          <th className="py-2 text-center font-normal">{tt("colCompletion")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key} className="border-b border-stone-100">
            <td className="py-2 text-start">{labels[r.key]}</td>
            <td className="py-2 text-center">{r.days}</td>
            <td className="py-2 text-center">{num(r.itemsPerDay)}</td>
            <td className="py-2 text-center">{pct(r.completion)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default async function ReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const { code: rawCode } = await params;
  const { lang: rawLang } = await searchParams;
  const lang: Lang = parseLang(rawLang);
  const tt: TT = (k, v) => t(lang, k, v);
  const code = decodeURIComponent(rawCode).toUpperCase();

  // نقرأ النصوص والمبالغ للحساب فقط، ولا نعرضها أبداً في التقرير
  const cycle = await prisma.cycle.findUnique({
    where: { code },
    include: {
      checkIns: { select: { dayIndex: true, sleep: true, pressure: true } },
      entries: { select: { dayIndex: true, text: true, kind: true, done: true, source: true, createdAt: true } },
      transactions: { select: { dayIndex: true, kind: true, createdAt: true } },
      focusChecks: { select: { dayIndex: true, avgReactionMs: true, variabilityMs: true, falseStarts: true } },
      planActivities: { select: { dayIndex: true, module: true } },
    },
  });
  // بلا كلمة سر لا نكشف حتى إن كان الكود موجوداً
  const access = await accessFromCookies();
  if (!cycle) {
    if (access.full) notFound();
    return <DoctorGate needFull />;
  }
  if (!canSeeCycle(access, cycle)) return <DoctorGate needFull />;

  const r: Report = buildReport(cycle);
  const [speechRows, voiceRows] = await Promise.all([loadSpeech(cycle.id), loadVoice(cycle.id)]);
  const c = buildClinical({
    checkIns: cycle.checkIns,
    entries: cycle.entries,
    transactions: cycle.transactions,
    focus: cycle.focusChecks,
    speech: (speechRows ?? []).map((x) => ({ dayIndex: x.dayIndex, kinds: x.markers.map((m) => m.kind) })),
    voice: voiceRows ?? [],
  });
  // ملاحظات Gemini عن آخر التسجيلات (وصف للصوت، بلا محتوى الكلام): الأحدث أولاً، بلا تكرار
  const voiceNotes: { day: number; note: string }[] = [];
  for (const v of [...(voiceRows ?? [])].reverse()) {
    if (!v.note || voiceNotes.some((x) => x.note === v.note) || voiceNotes.length >= 3) continue;
    if (c.hasBaseline && (v.dayIndex < c.recentWin[0] || v.dayIndex > c.recentWin[1])) continue;
    voiceNotes.push({ day: v.dayIndex, note: v.note });
  }
  const voiceDemo = (voiceRows ?? []).some((v) => v.method === "demo");
  const vcFew = "vcSmall" as Key;
  // أمثلة العلامات: من آخر 7 أيام إن كان المرجع جاهزاً، وإلا من كل الدورة. مثالان لكل نوع، الأحدث أولاً
  const exampleWin = c.hasBaseline ? c.recentWin : ([1, c.today] as [number, number]);
  const examples = {} as Record<SpeechKind, { day: number; quote: string; earlier?: { day: number; quote: string } }[]>;
  for (const kind of SPEECH_KINDS) {
    const seen = new Set<string>();
    examples[kind] = [];
    for (const row of [...(speechRows ?? [])].reverse()) {
      if (row.dayIndex < exampleWin[0] || row.dayIndex > exampleWin[1]) continue;
      for (const m of row.markers) {
        if (m.kind !== kind || seen.has(m.quote) || examples[kind].length >= 2) continue;
        seen.add(m.quote);
        examples[kind].push({
          day: row.dayIndex,
          quote: m.quote,
          // التكرار يُعرض مع المرة الأولى ويومها، ليتأكد الطبيب بنفسه أنها القصة نفسها
          earlier: m.earlier ? { day: row.dayIndex - m.earlier.daysAgo, quote: m.earlier.quote } : undefined,
        });
      }
    }
  }
  const byRules = (speechRows ?? []).filter((x) => x.method === "rules").length;
  const anyExample = SPEECH_KINDS.some((k) => examples[k].length > 0);
  // التزام خطة المتابعة: نسب أيام فقط للوحدات المفعّلة، بلا نصوص ولا مبالغ
  const planDays = Math.min(cycle.durationDays, dayIndexOf(cycle.startedAt));
  const planRows = planAdherence({
    activeModules: cycle.activeModules,
    durationDays: cycle.durationDays,
    dayIndex: dayIndexOf(cycle.startedAt),
    checkIns: cycle.checkIns,
    entries: cycle.entries,
    transactions: cycle.transactions,
    focusChecks: cycle.focusChecks,
    planActivities: cycle.planActivities,
  });
  const planRated = planRows.map((p) => p.rate).filter((x): x is number => x !== null);
  const avgPlan = planRated.length ? planRated.reduce((a, b) => a + b, 0) / planRated.length : null;
  const worseText = c.worse.map((k) => tt(MOVED_KEY[k])).join(lang === "ar" ? "، " : ", ");
  const leftToTrend = Math.max(0, TREND_FROM_DAY - c.today);
  const baselineActive = c.daily.slice(0, BASELINE_DAYS).filter((p) => p.items > 0).length;
  // "2 من 7": عدد الجمل التي فيها العلامة من كل الجمل المفحوصة بالفترة
  const spN = (x: { recent: number; baseline: number }) => ({
    base: tt("spOf", { k: x.baseline, n: c.speech.sentencesBaseline }),
    recent: tt("spOf", { k: x.recent, n: c.speech.sentencesRecent }),
  });
  const trendRows = [
    { label: tt("trendActive"), c: c.consistency.recentRate, fmt: pctOf, flag: true },
    { label: tt("taskRate"), c: c.tasks.rate, fmt: pctOf, flag: true },
    { label: tt("c6Items"), c: c.cadence.itemsPerActiveDay, fmt: f1, flag: true },
    { label: tt("c5Density"), c: c.notes.perDay, fmt: f1, flag: true },
    { label: tt("c7Reaction"), c: c.focus.reactionMs, fmt: f0, flag: true },
    { label: tt("c7Var"), c: c.focus.variabilityMs, fmt: f0, flag: true },
    { label: tt("c7False"), c: c.focus.falseStarts, fmt: f2, flag: true },
    { label: tt("spAny"), c: c.speech.any, fmt: pctOf, flag: true, n: spN(c.speech.counts.any), fewKey: "spSmall" as Key },
    { label: tt("vcRate"), c: c.voice.rate, fmt: f0, flag: true, fewKey: vcFew },
    { label: tt("vcPauses"), c: c.voice.pausesPerMin, fmt: f1, flag: true, fewKey: vcFew },
    { label: tt("vcFillers"), c: c.voice.fillersPerMin, fmt: f1, flag: true, fewKey: vcFew },
    { label: tt("c5Voice"), c: c.notes.voiceShare, fmt: pctOf },
  ];
  const voiceTableRows = [
    { label: tt("vcRate"), c: c.voice.rate, fmt: f0, flag: true, fewKey: vcFew },
    { label: tt("vcPauses"), c: c.voice.pausesPerMin, fmt: f1, flag: true, fewKey: vcFew },
    { label: tt("vcFillers"), c: c.voice.fillersPerMin, fmt: f1, flag: true, fewKey: vcFew },
    { label: tt("vcPauseLen"), c: c.voice.pauseLength, fmt: f1, flag: true, fewKey: vcFew },
  ];
  const speechTableRows = [
    { label: tt("spAny"), c: c.speech.any, fmt: pctOf, flag: true, n: spN(c.speech.counts.any), fewKey: "spSmall" as Key },
    ...SPEECH_KINDS.map((k) => ({
      label: tt(SPEECH_LABEL[k]),
      c: c.speech.byKind[k],
      fmt: pctOf,
      flag: true,
      n: spN(c.speech.counts.byKind[k]),
      fewKey: "spSmall" as Key,
    })),
  ];
  const chartCommon = {
    days: c.today,
    baseWin: c.baseWin,
    recentWin: c.recentWin,
    showWindows: c.hasBaseline,
    legendBase: tt("cColBase"),
    legendRecent: tt("cColRecent"),
    legendAvg: tt("chartAvg"),
    dayLabel: tt("chartDay"),
  };
  const sleepLabels = { 3: tt("sleepGood"), 2: tt("sleepFair"), 1: tt("sleepPoor") };
  const pressureLabels = { 1: tt("pressureLow"), 2: tt("pressureMedium"), 3: tt("pressureHigh") };
  const locale = lang === "ar" ? "ar" : "en-US";

  return (
    <main
      className="relative left-1/2 -translate-x-1/2 space-y-6"
      style={{ width: "min(100vw - 2rem, 56rem)" }}
      dir={lang === "ar" ? "rtl" : "ltr"}
      lang={lang}
    >
      <header className="space-y-2">
        <div className="flex items-center justify-between gap-2 print:hidden">
          <Link href={`/doctor?lang=${lang}`} className="text-sm text-stone-500 underline underline-offset-4">
            {tt("backToDoctor")}
          </Link>
          <div className="flex items-center gap-2">
            <LangToggle lang={lang} />
            <PrintButton label={tt("printPdf")} />
          </div>
        </div>
        <h1 className="text-2xl font-semibold text-sage-700">{tt("reportTitle")}</h1>
        <p className="text-sm text-stone-500">
          <span dir="ltr" className="font-mono">{cycle.code}</span> ·{" "}
          {cycle.status === "active" ? tt("interim") : tt("cycleClosed")}
          {cycle.isDemo && (
            <span className="ms-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
              {tt("cDemo")}
            </span>
          )}
          {cycle.reportSentAt &&
            ` · ${tt("sentOn", { date: cycle.reportSentAt.toLocaleDateString(locale) })}`}
        </p>
        <p className="text-xs text-stone-500">{tt("reportScope")}</p>
      </header>

      {c.status === "ready" ? (
        <p
          className={
            c.worse.length
              ? "rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-base font-medium text-amber-900"
              : "rounded-2xl border border-sage-200 bg-sage-50 px-4 py-4 text-base font-medium text-ink"
          }
        >
          {c.worse.length
            ? tt("verdictWorse", { n: c.worse.length, total: VERDICT_KEYS.length, list: worseText })
            : tt("verdictNone", { total: VERDICT_KEYS.length })}
        </p>
      ) : (
        <p className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-4 text-base text-stone-700">
          {c.status === "collecting"
            ? tt("trendCollecting", { left: leftToTrend })
            : c.status === "gap"
              ? tt("trendGap", { left: leftToTrend })
              : tt("trendSparse", { n: baselineActive })}
        </p>
      )}

      <section className="card space-y-4 print:break-inside-avoid">
        <div className="space-y-1">
          <h2 className="font-medium text-sage-700">{tt("trendTitle")}</h2>
          {c.hasBaseline && (
            <p className="text-xs text-stone-500">
              {tt("trendWindows", { b1: c.baseWin[0], b2: c.baseWin[1], r1: c.recentWin[0], r2: c.recentWin[1] })}
            </p>
          )}
        </div>
        {c.hasBaseline && <CmpTable tt={tt} showBase rows={trendRows} />}
        {c.hasBaseline && (
          <p className="text-xs text-stone-500">
            {tt("c7Checks")}: {c.focus.checksBaseline} · {c.focus.checksRecent}
          </p>
        )}
        <div className="grid gap-6 md:grid-cols-2">
          <TrendChart {...chartCommon} title={tt("chartItems")} mode="bar" values={c.daily.map((p) => p.items)} />
          <TrendChart
            {...chartCommon}
            title={tt("chartReaction")}
            mode="dot"
            values={c.daily.map((p) => p.reactionMs)}
          />
        </div>
        <p className="text-xs text-stone-500">{tt("trendNote")}</p>
      </section>

      <section className="card space-y-4 print:break-inside-avoid">
        <div className="space-y-1">
          <h2 className="font-medium text-sage-700">{tt("spTitle")}</h2>
          <p className="text-xs text-stone-500">{tt("spIntro")}</p>
        </div>
        {speechRows === null ? (
          <p className="text-sm text-stone-500">{tt("spUnavailable")}</p>
        ) : speechRows.length === 0 ? (
          <p className="text-sm text-stone-500">{tt("spNone")}</p>
        ) : (
          <>
            <CmpTable tt={tt} showBase={c.hasBaseline} rows={speechTableRows} />
            <p className="text-xs text-stone-500">
              {c.hasBaseline
                ? tt("spCounts", { b: c.speech.sentencesBaseline, r: c.speech.sentencesRecent, m: SPEECH_MIN })
                : tt("spCountsAll", { n: speechRows.length })}
            </p>
            <div className="space-y-2">
              <h3 className="text-sm font-medium text-ink">
                {c.hasBaseline ? tt("spExamples") : tt("spExamplesAll")}
              </h3>
              {anyExample ? (
                <ul className="space-y-1 text-sm">
                  {SPEECH_KINDS.filter((k) => examples[k].length > 0).map((k) =>
                    examples[k].some((ex) => ex.earlier) ? (
                      <li key={k} className="space-y-1">
                        <span className="text-stone-500">{tt(SPEECH_LABEL[k])}:</span>
                        {examples[k].map((ex, i) => (
                          <div key={i} className="ms-3 border-s-2 border-stone-200 ps-3">
                            <div>
                              <bdi className="text-ink">«{ex.quote}»</bdi>{" "}
                              <span className="text-xs text-stone-400">({tt("spDay", { n: ex.day })})</span>
                            </div>
                            {ex.earlier && (
                              <div className="text-xs text-stone-500">
                                {tt("spFirstTold", { n: ex.earlier.day })}: <bdi>«{ex.earlier.quote}»</bdi>
                              </div>
                            )}
                          </div>
                        ))}
                      </li>
                    ) : (
                    <li key={k}>
                      <span className="text-stone-500">{tt(SPEECH_LABEL[k])}: </span>
                      {examples[k].map((ex, i) => (
                        <span key={i}>
                          {i > 0 && <span className="text-stone-400"> · </span>}
                          <bdi className="text-ink">«{ex.quote}»</bdi>{" "}
                          <span className="text-xs text-stone-400">({tt("spDay", { n: ex.day })})</span>
                        </span>
                      ))}
                    </li>
                    ),
                  )}
                </ul>
              ) : (
                <p className="text-sm text-stone-500">{tt("spNoExamples")}</p>
              )}
            </div>
            <TrendChart
              {...chartCommon}
              title={tt("chartMarkers")}
              mode="bar"
              percent
              values={c.daily.map((p) => p.markerShare)}
            />
            {byRules > 0 && <p className="text-xs text-amber-800">{tt("spRules", { n: byRules })}</p>}
          </>
        )}
        <p className="text-xs text-stone-500">{tt("spNote")}</p>
      </section>

      <section className="card space-y-4 print:break-inside-avoid">
        <div className="space-y-1">
          <h2 className="font-medium text-sage-700">{tt("vcTitle")}</h2>
          <p className="text-xs text-stone-500">{tt("vcIntro")}</p>
        </div>
        {voiceRows === null ? (
          <p className="text-sm text-stone-500">{tt("vcUnavailable")}</p>
        ) : voiceRows.length === 0 ? (
          <p className="text-sm text-stone-500">{tt("vcNone")}</p>
        ) : (
          <>
            {voiceDemo && <p className="text-xs text-amber-800">{tt("vcDemo")}</p>}
            <CmpTable tt={tt} showBase={c.hasBaseline} rows={voiceTableRows} />
            <p className="text-xs text-stone-500">
              {c.hasBaseline
                ? tt("vcCounts", { bs: c.voice.secondsBaseline, b: c.voice.clipsBaseline, rs: c.voice.secondsRecent, r: c.voice.clipsRecent, m: VOICE_MIN_SEC, x: VOICE_MIN_CLIP_SEC })
                : tt("vcCountsAll", { s: Math.round(voiceRows.filter((v) => v.seconds >= VOICE_MIN_CLIP_SEC).reduce((a, v) => a + v.seconds, 0)), n: voiceRows.filter((v) => v.seconds >= VOICE_MIN_CLIP_SEC).length, x: VOICE_MIN_CLIP_SEC, m: VOICE_MIN_SEC })}
            </p>
            {voiceNotes.length > 0 && (
              <div className="space-y-1">
                <h3 className="text-sm font-medium text-ink">{tt("vcNotes")}</h3>
                <ul className="space-y-1 text-sm">
                  {voiceNotes.map((x, i) => (
                    <li key={i}>
                      <bdi className="text-ink">{x.note}</bdi>{" "}
                      <span className="text-xs text-stone-400">({tt("spDay", { n: x.day })})</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <TrendChart {...chartCommon} title={tt("chartVoice")} mode="dot" values={c.daily.map((p) => p.voiceWpm)} />
          </>
        )}
        <p className="text-xs text-stone-500">{tt("vcNote")}</p>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
      <Card title={tt("c2")}>
        <div className="grid grid-cols-3 gap-3">
          <Stat label={tt("c2Recent")} value={`${c.consistency.activeRecent} / 7`} />
          <Stat label={tt("c2Gap")} value={String(c.consistency.longestGap)} />
        </div>
      </Card>

      <Card title={tt("c3")}>
        <div className="grid grid-cols-2 gap-3">
          <Stat label={tt("taskRateRecent")} value={c.tasks.rate.recent === null ? "—" : pctOf(c.tasks.rate.recent)} />
          <Stat label={tt("c3Open")} value={`${c.tasks.openOld} / ${c.tasks.totalOld}`} />
        </div>
      </Card>

      <Card title={tt("c4")}>
        <CmpTable
          tt={tt}
          showBase={c.hasBaseline}
          rows={(["morning", "midday", "evening", "late"] as const).map((k) => ({
            label: tt(RHYTHM_KEY[k]),
            c: c.rhythm[k],
            fmt: pctOf,
          }))}
        />
      </Card>

      </div>

      <section className="space-y-4">
        <div className="space-y-1 border-t border-stone-200 pt-6">
          <h2 className="font-medium text-stone-600">{tt("wholeTitle")}</h2>
          <p className="text-xs text-stone-500">{tt("wholeNote")}</p>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Stat label={tt("statActiveDays")} value={`${r.activeDays} / 30`} />
          <Stat label={tt("taskRate")} value={pct(r.tasks.rate)} />
          <Stat label={tt("planAvg")} value={pct(avgPlan)} />
        </div>
        <div className="grid gap-6 md:grid-cols-2">
      <Card title={tt("s1")}>
        <Bar label={tt("statActiveDays")} value={r.checkInDays ? r.activeDays / 30 : null} />
        <p className="text-xs text-stone-500">{tt("s1Note")}</p>
      </Card>

      <Card title={tt("s2")}>
        <div className="grid grid-cols-2 gap-3">
          <Stat label={tt("tasksLogged")} value={String(r.tasks.total)} />
          <Stat label={tt("tasksDoneStat")} value={String(r.tasks.done)} />
        </div>
        <Bar label={tt("taskRate")} value={r.tasks.rate} />
      </Card>

      <Card title={tt("s3")}>
        <div className="grid grid-cols-3 gap-3">
          <Stat label={tt("expenseCount")} value={String(r.finance.expenseCount)} />
          <Stat label={tt("incomeCount")} value={String(r.finance.incomeCount)} />
          <Stat label={tt("financeDays")} value={String(r.finance.activeDays)} />
        </div>
        <p className="text-xs text-stone-500">{tt("s3Note")}</p>
      </Card>

      <Card title={tt("s5")}>
        <GroupTable rows={r.bySleep} labels={sleepLabels} tt={tt} />
        <GroupTable rows={r.byPressure} labels={pressureLabels} tt={tt} />
        <p className="text-xs text-stone-500">{tt("s5Note")}</p>
      </Card>

      <Card title={tt("planReportTitle")}>
        <p className="text-xs text-stone-500">
          {tt("planReportLength", { n: cycle.durationDays })} ·{" "}
          {tt("planReportDays", { n: planDays, total: cycle.durationDays })}
        </p>
        {planRows.length === 0 ? (
          <p className="text-sm text-stone-500">{tt("planReportEmpty")}</p>
        ) : (
          planRows.map((row) => <Bar key={row.module} label={tt(MODULE_KEYS[row.module].title)} value={row.rate} />)
        )}
      </Card>

        </div>
      </section>

      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900 print:break-inside-avoid">
        {tt("disclaimer")}
      </div>
    </main>
  );
}
