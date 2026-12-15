// مؤشرات سلوكية مجمّعة للتقرير، مع "الاتجاه": مقارنة المريض بنفسه.
// المرجع = أول أسبوعين من الدورة (طبيعته هو)، والفترة الأخيرة = آخر 7 أيام.
// لا تحتوي نصوصاً ولا مبالغ ولا أسماء. لا تُصدر حكماً طبياً، بل تعرض الأرقام وتغيّرها.

export type ClinicalInput = {
  checkIns: { dayIndex: number }[];
  entries: { dayIndex: number; kind: string; done: boolean; source: string; createdAt: Date }[];
  transactions: { dayIndex: number; createdAt: Date }[];
  focus: { dayIndex: number; avgReactionMs: number; variabilityMs: number; falseStarts: number }[];
};

/**
 * نوع التغيّر:
 * pct = نسبة مئوية نسبية (للأعداد والأزمنة)،
 * pts = فرق بالنقاط المئوية (للنسب، والقيم أصلاً 0–100)،
 * abs = فرق مباشر (لأرقام صغيرة مثل الضغطات المبكرة لكل فحص).
 */
export type ChangeUnit = "pct" | "pts" | "abs";

export type Compare = {
  recent: number | null;
  baseline: number | null;
  /** التغيّر حسب unit. null إذا المرجع غير جاهز أو البيانات قليلة */
  change: number | null;
  unit: ChangeUnit;
  /** false إذا كانت العيّنة في إحدى الفترتين أقل من الحد الأدنى */
  enough: boolean;
};

export type Win = [number, number];
export type Bucket = "morning" | "midday" | "evening" | "late";

/** حالة المرجع: جاهز، أو لسا عم يتجمّع، أو جاهز والمقارنة ما بلشت، أو أول أسبوعين فيهم بيانات قليلة */
export type TrendStatus = "ready" | "collecting" | "gap" | "sparse";

export const BASELINE_DAYS = 14; // أول أسبوعين = طبيعة المريض
export const RECENT_DAYS = 7; // آخر أسبوع
export const TREND_FROM_DAY = BASELINE_DAYS + RECENT_DAYS; // أول يوم تظهر فيه المقارنة بلا تداخل (21)
export const MIN_BASELINE_ACTIVE = 5; // أقل عدد أيام نشطة بأول أسبوعين ليكون المرجع موثوقاً
export const MIN_SAMPLE = 3; // أقل عيّنة لكل مؤشر بكل فترة
export const MOVE_THRESHOLD = 10; // تغيّر واضح: أكثر من 10% أو 10 نقاط

export type DailyPoint = { day: number; items: number; reactionMs: number | null };

export type ClinicalReport = {
  today: number;
  status: TrendStatus;
  hasBaseline: boolean;
  baseWin: Win;
  recentWin: Win;
  consistency: { activeRecent: number; recentRate: Compare; active30: number; total30: number; longestGap: number };
  tasks: { rate: Compare; openOld: number; totalOld: number };
  rhythm: Record<Bucket, Compare>;
  notes: { perDay: Compare; voiceShare: Compare };
  cadence: { itemsPerActiveDay: Compare };
  focus: { reactionMs: Compare; variabilityMs: Compare; falseStarts: Compare; checksRecent: number; checksBaseline: number };
  movedOver10: string[]; // مفاتيح المؤشرات التي تغيّرت بأكثر من الحد
  daily: DailyPoint[];
};

const inWin = (day: number, w: Win) => day >= w[0] && day <= w[1];
const daysIn = (w: Win) => w[1] - w[0] + 1;
const avg = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** نوافذ المقارنة وحالة المرجع حسب اليوم الحالي ونشاط أول أسبوعين */
export function trendWindows(
  today: number,
  baselineActiveDays: number,
): { status: TrendStatus; baseWin: Win; recentWin: Win } {
  const baseWin: Win = [1, BASELINE_DAYS];
  const recentWin: Win = [Math.max(1, today - RECENT_DAYS + 1), today];
  if (today < BASELINE_DAYS) return { status: "collecting", baseWin, recentWin };
  if (baselineActiveDays < MIN_BASELINE_ACTIVE) return { status: "sparse", baseWin, recentWin };
  if (today < TREND_FROM_DAY) return { status: "gap", baseWin, recentWin };
  return { status: "ready", baseWin, recentWin };
}

/** مقارنة قيمة الفترة الأخيرة بالمرجع، مع حد أدنى للعيّنة في الفترتين */
export function compare(
  recent: number | null,
  baseline: number | null,
  unit: ChangeUnit,
  nRecent = Infinity,
  nBase = Infinity,
  min = MIN_SAMPLE,
): Compare {
  const enough = nRecent >= min && nBase >= min;
  let change: number | null = null;
  if (enough && recent !== null && baseline !== null) {
    if (unit === "pct") change = baseline !== 0 ? ((recent - baseline) / baseline) * 100 : null;
    else change = recent - baseline;
  }
  return { recent, baseline, change, unit, enough };
}

/** ساعة التوقيت المحلي للمستخدم (الإمارات UTC+4) لتقسيم اليوم */
function bucketOf(date: Date): Bucket {
  const h = (date.getUTCHours() + 4) % 24;
  if (h >= 5 && h < 11) return "morning";
  if (h >= 11 && h < 16) return "midday";
  if (h >= 16 && h < 21) return "evening";
  return "late";
}

export function buildClinical(d: ClinicalInput): ClinicalReport {
  // اليوم الحالي من البيانات نفسها، لا من الساعة، حتى تكون الأرقام متسقة للدورات المغلقة
  const today = Math.max(
    1,
    ...d.checkIns.map((c) => c.dayIndex),
    ...d.entries.map((e) => e.dayIndex),
    ...d.transactions.map((t) => t.dayIndex),
    ...d.focus.map((f) => f.dayIndex),
  );

  // أيام النشاط وعدد البنود في كل يوم (ملاحظات + مهام + حركات)
  const itemDays = new Map<number, number>();
  for (const e of d.entries) itemDays.set(e.dayIndex, (itemDays.get(e.dayIndex) ?? 0) + 1);
  for (const t of d.transactions) itemDays.set(t.dayIndex, (itemDays.get(t.dayIndex) ?? 0) + 1);
  const activeIn = (w: Win) => [...itemDays.keys()].filter((day) => inWin(day, w)).length;

  const { status, baseWin, recentWin } = trendWindows(today, activeIn([1, BASELINE_DAYS]));
  const recentW = recentWin;
  const baseW: Win | null = status === "ready" ? baseWin : null;

  // الانتظام: نسبة الأيام النشطة (0–100)
  const rateIn = (w: Win | null) => (w ? (activeIn(w) / daysIn(w)) * 100 : null);
  const recentRate = compare(rateIn(recentW), rateIn(baseW), "pts");

  const total30 = Math.min(30, today);
  const active30 = [...itemDays.keys()].filter((day) => day > today - total30 && day <= today).length;
  let longestGap = 0;
  let run = 0;
  for (let day = 1; day <= today; day++) {
    if (itemDays.has(day)) run = 0;
    else {
      run++;
      longestGap = Math.max(longestGap, run);
    }
  }

  // المهام: نسبة الإنجاز (0–100)، والمتراكم = مهام من يومين أو أكثر ما زالت غير منجزة
  const tasksIn = (w: Win | null) => (w ? d.entries.filter((e) => e.kind === "task" && inWin(e.dayIndex, w)) : []);
  const taskRate = (w: Win | null) => {
    const ts = tasksIn(w);
    return ts.length ? (ts.filter((t) => t.done).length / ts.length) * 100 : null;
  };
  const oldTasks = d.entries.filter((e) => e.kind === "task" && e.dayIndex <= today - 2);
  const tasks = compare(taskRate(recentW), taskRate(baseW), "pts", tasksIn(recentW).length, tasksIn(baseW).length);

  // إيقاع اليوم: توزيع البنود على الفترات (0–100)
  const stampsIn = (w: Win | null) =>
    w
      ? [
          ...d.entries.filter((e) => inWin(e.dayIndex, w)).map((e) => e.createdAt),
          ...d.transactions.filter((t) => inWin(t.dayIndex, w)).map((t) => t.createdAt),
        ]
      : [];
  const shares = (w: Win | null) => {
    const ds = stampsIn(w);
    const counts: Record<Bucket, number> = { morning: 0, midday: 0, evening: 0, late: 0 };
    for (const x of ds) counts[bucketOf(x)]++;
    const out = {} as Record<Bucket, number | null>;
    for (const k of Object.keys(counts) as Bucket[]) out[k] = ds.length ? (counts[k] / ds.length) * 100 : null;
    return { out, n: ds.length };
  };
  const recentShares = shares(recentW);
  const baseShares = shares(baseW);
  const rhythm = {} as ClinicalReport["rhythm"];
  for (const k of ["morning", "midday", "evening", "late"] as Bucket[]) {
    rhythm[k] = compare(recentShares.out[k], baseShares.out[k], "pts", recentShares.n, baseShares.n, 5);
  }

  // الملاحظات: عددها اليومي، ونسبة الصوت منها (0–100)
  const notesIn = (w: Win | null) => (w ? d.entries.filter((e) => e.kind === "note" && inWin(e.dayIndex, w)) : []);
  const notesPerDay = (w: Win | null) => (w ? notesIn(w).length / daysIn(w) : null);
  const voiceShare = (w: Win | null) => {
    const ns = notesIn(w);
    return ns.length ? (ns.filter((n) => n.source === "voice").length / ns.length) * 100 : null;
  };
  const perDay = compare(notesPerDay(recentW), notesPerDay(baseW), "pct");
  const voice = compare(voiceShare(recentW), voiceShare(baseW), "pts", notesIn(recentW).length, notesIn(baseW).length);

  // الوتيرة: البنود في كل يوم نشط
  const activeDaysOf = (w: Win | null) => (w ? [...itemDays].filter(([day]) => inWin(day, w)) : []);
  const itemsPerActive = (w: Win | null) => {
    const days = activeDaysOf(w);
    return days.length ? days.reduce((s, [, n]) => s + n, 0) / days.length : null;
  };
  const cadence = compare(
    itemsPerActive(recentW),
    itemsPerActive(baseW),
    "pct",
    activeDaysOf(recentW).length,
    activeDaysOf(baseW).length,
  );

  // فحص التفاعل: المتوسط والتذبذب والضغطات المبكرة
  const focusIn = (w: Win | null) => (w ? d.focus.filter((f) => inWin(f.dayIndex, w)) : []);
  const focusAvg = (w: Win | null, key: "avgReactionMs" | "variabilityMs") => avg(focusIn(w).map((f) => f[key]));
  const focusFalse = (w: Win | null) => avg(focusIn(w).map((f) => f.falseStarts));
  const nfR = focusIn(recentW).length;
  const nfB = focusIn(baseW).length;
  const reactionMs = compare(focusAvg(recentW, "avgReactionMs"), focusAvg(baseW, "avgReactionMs"), "pct", nfR, nfB);
  const variabilityMs = compare(focusAvg(recentW, "variabilityMs"), focusAvg(baseW, "variabilityMs"), "pct", nfR, nfB);
  const falseStarts = compare(focusFalse(recentW), focusFalse(baseW), "abs", nfR, nfB);

  const moved: [string, Compare][] = [
    ["activeRate", recentRate],
    ["taskRate", tasks],
    ["notesPerDay", perDay],
    ["itemsPerActive", cadence],
    ["reaction", reactionMs],
    ["variability", variabilityMs],
    ["voiceShare", voice],
  ];
  const movedOver10 = moved
    .filter(([, c]) => c.change !== null && Math.abs(c.change) > MOVE_THRESHOLD)
    .map(([k]) => k);

  // السلسلة اليومية للرسم: عدد البنود وزمن الاستجابة لكل يوم
  const daily: DailyPoint[] = [];
  for (let day = 1; day <= today; day++) {
    daily.push({
      day,
      items: itemDays.get(day) ?? 0,
      reactionMs: avg(d.focus.filter((f) => f.dayIndex === day).map((f) => f.avgReactionMs)),
    });
  }

  return {
    today,
    status,
    hasBaseline: status === "ready",
    baseWin,
    recentWin,
    consistency: { activeRecent: activeIn(recentW), recentRate, active30, total30, longestGap },
    tasks: { rate: tasks, openOld: oldTasks.filter((t) => !t.done).length, totalOld: oldTasks.length },
    rhythm,
    notes: { perDay, voiceShare: voice },
    cadence: { itemsPerActiveDay: cadence },
    focus: { reactionMs, variabilityMs, falseStarts, checksRecent: nfR, checksBaseline: nfB },
    movedOver10,
    daily,
  };
}
