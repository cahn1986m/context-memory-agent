import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { buildReport, type GroupRow, type Report } from "@/lib/analytics";
import { PrintButton } from "@/components/PrintButton";
import { buildClinical, MOVE_THRESHOLD, TREND_FROM_DAY, BASELINE_DAYS, type Compare } from "@/lib/clinical";
import { TrendChart } from "@/components/TrendChart";
import { LangToggle } from "@/components/LangToggle";
import { t, parseLang, type Key, type Lang } from "@/lib/i18n";
import { planAdherence, MODULE_KEYS } from "@/lib/plan";
import { dayIndexOf } from "@/lib/cycle";

export const dynamic = "force-dynamic";

const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)}%`);
const num = (x: number | null, digits = 1) => (x === null ? "—" : x.toFixed(digits));
const pctOf = (n: number) => `${Math.round(n)}%`;
const f0 = (n: number) => String(Math.round(n));
const f1 = (n: number) => n.toFixed(1);
const f2 = (n: number) => n.toFixed(2);
const deltaOf = (p: number | null) => (p === null ? "—" : `${p >= 0 ? "+" : ""}${Math.round(p)}%`);

/** مفاتيح المؤشرات التي تغيّرت بأكثر من 10% إلى نصوص مترجمة */
const MOVED_KEY: Record<string, Key> = {
  activeRate: "mActiveRate",
  taskRate: "mTaskRate",
  notesPerDay: "mNotes",
  itemsPerActive: "mItems",
  reaction: "mReaction",
  variability: "mVariability",
  falseStarts: "mFalse",
  voiceShare: "mVoice",
};

const RHYTHM_KEY: Record<"morning" | "midday" | "evening" | "late", Key> = {
  morning: "c4Morning",
  midday: "c4Midday",
  evening: "c4Evening",
  late: "c4Late",
};

/** نص التغيّر: % نسبي للأعداد والأزمنة، نقاط للنسب، وفرق مباشر للأرقام الصغيرة */
function changeText(c: Compare, tt: TT): string {
  if (!c.enough) return tt("trendFew");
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
  rows: { label: string; c: Compare; fmt: (n: number) => string; flag?: boolean }[];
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
          const { recent, baseline, change } = r.c;
          const clear = !!r.flag && change !== null && Math.abs(change) > MOVE_THRESHOLD;
          return (
            <tr key={r.label} className="border-b border-stone-100">
              <td className="py-2 text-start">{r.label}</td>
              {showBase && <td className="py-2 text-center">{baseline === null ? "—" : r.fmt(baseline)}</td>}
              <td className="py-2 text-center">{recent === null ? "—" : r.fmt(recent)}</td>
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
                    title={clear ? tt("trendClear") : undefined}
                  >
                    {changeText(r.c, tt)}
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
  if (!cycle) notFound();

  const r: Report = buildReport(cycle);
  const c = buildClinical({
    checkIns: cycle.checkIns,
    entries: cycle.entries,
    transactions: cycle.transactions,
    focus: cycle.focusChecks,
  });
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
  const movedText = c.movedOver10.map((k) => tt(MOVED_KEY[k])).join(lang === "ar" ? "، " : ", ");
  const leftToTrend = Math.max(0, TREND_FROM_DAY - c.today);
  const baselineActive = c.daily.slice(0, BASELINE_DAYS).filter((p) => p.items > 0).length;
  const trendRows = [
    { label: tt("trendActive"), c: c.consistency.recentRate, fmt: pctOf, flag: true },
    { label: tt("taskRate"), c: c.tasks.rate, fmt: pctOf, flag: true },
    { label: tt("c6Items"), c: c.cadence.itemsPerActiveDay, fmt: f1, flag: true },
    { label: tt("c5Density"), c: c.notes.perDay, fmt: f1, flag: true },
    { label: tt("c7Reaction"), c: c.focus.reactionMs, fmt: f0, flag: true },
    { label: tt("c7Var"), c: c.focus.variabilityMs, fmt: f0, flag: true },
    { label: tt("c5Voice"), c: c.notes.voiceShare, fmt: pctOf, flag: true },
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

      <div className="grid grid-cols-3 gap-3">
        <Stat label={tt("statActiveDays")} value={`${r.activeDays} / 30`} />
        <Stat label={tt("taskRate")} value={pct(r.tasks.rate)} />
        <Stat label={tt("planAvg")} value={pct(avgPlan)} />
      </div>

      <section className="card space-y-4 print:break-inside-avoid">
        <div className="space-y-1">
          <h2 className="font-medium text-sage-700">{tt("trendTitle")}</h2>
          {c.hasBaseline && (
            <p className="text-xs text-stone-500">
              {tt("trendWindows", { b1: c.baseWin[0], b2: c.baseWin[1], r1: c.recentWin[0], r2: c.recentWin[1] })}
            </p>
          )}
        </div>
        {c.status === "ready" ? (
          <p
            className={
              c.movedOver10.length
                ? "rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900"
                : "rounded-xl bg-stone-50 px-4 py-3 text-sm text-ink"
            }
          >
            {c.movedOver10.length ? tt("trendMoved", { list: movedText }) : tt("trendNone")}
          </p>
        ) : (
          <p className="rounded-xl bg-stone-50 px-4 py-3 text-sm text-stone-600">
            {c.status === "collecting"
              ? tt("trendCollecting", { left: leftToTrend })
              : c.status === "gap"
                ? tt("trendGap", { left: leftToTrend })
                : tt("trendSparse", { n: baselineActive })}
          </p>
        )}
        {c.hasBaseline && <CmpTable tt={tt} showBase rows={trendRows} />}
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

      <Card title={tt("s4")}>
        <div className="grid grid-cols-2 gap-3">
          <Stat label={tt("repeatedRate")} value={pct(r.repetition.rate)} />
          <Stat label={tt("repeatedOf")} value={`${r.repetition.repeated} / ${r.repetition.compared}`} />
        </div>
        <p className="text-xs text-stone-500">{tt("s4Note")}</p>
      </Card>

      <Card title={tt("s5")}>
        <GroupTable rows={r.bySleep} labels={sleepLabels} tt={tt} />
        <GroupTable rows={r.byPressure} labels={pressureLabels} tt={tt} />
        <p className="text-xs text-stone-500">{tt("s5Note")}</p>
      </Card>

      <Card title={tt("c2")}>
        <div className="grid grid-cols-3 gap-3">
          <Stat label={tt("c2Recent")} value={`${c.consistency.activeRecent} / 7`} />
          <Stat label={tt("c2Gap")} value={String(c.consistency.longestGap)} />
        </div>
      </Card>

      <Card title={tt("c3")}>
        <div className="grid grid-cols-2 gap-3">
          <Stat label={tt("taskRate")} value={c.tasks.rate.recent === null ? "—" : pctOf(c.tasks.rate.recent)} />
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

      <Card title={tt("c5")}>
        <CmpTable
          tt={tt}
          showBase={c.hasBaseline}
          rows={[
            { label: tt("c5Density"), c: c.notes.perDay, fmt: f1 },
            { label: tt("c5Voice"), c: c.notes.voiceShare, fmt: pctOf },
          ]}
        />
      </Card>

      <Card title={tt("c6")}>
        <CmpTable
          tt={tt}
          showBase={c.hasBaseline}
          rows={[{ label: tt("c6Items"), c: c.cadence.itemsPerActiveDay, fmt: f1 }]}
        />
      </Card>

      <Card title={tt("c7")}>
        <CmpTable
          tt={tt}
          showBase={c.hasBaseline}
          rows={[
            { label: tt("c7Reaction"), c: c.focus.reactionMs, fmt: f0 },
            { label: tt("c7Var"), c: c.focus.variabilityMs, fmt: f0 },
            { label: tt("c7False"), c: c.focus.falseStarts, fmt: f2 },
          ]}
        />
        <p className="text-xs text-stone-500">
          {tt("c7Checks")}: {c.hasBaseline ? `${c.focus.checksBaseline} · ${c.focus.checksRecent}` : c.focus.checksRecent}
        </p>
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

      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900 print:break-inside-avoid">
        {tt("disclaimer")}
      </div>
    </main>
  );
}
