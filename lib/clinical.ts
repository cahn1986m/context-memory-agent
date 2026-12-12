// مؤشرات سلوكية مجمّعة للتقرير: آخر 7 أيام مقارنة بالأيام السابقة (المرجع).
// لا تحتوي نصوصاً ولا مبالغ ولا أسماء. لا تُصدر حكماً طبياً، بل تعرض الأرقام وتغيّرها.

export type ClinicalInput = {
  checkIns: { dayIndex: number }[];
  entries: { dayIndex: number; kind: string; done: boolean; source: string; createdAt: Date }[];
  transactions: { dayIndex: number; createdAt: Date }[];
  focus: { dayIndex: number; avgReactionMs: number; variabilityMs: number; falseStarts: number }[];
};

export type Compare = { recent: number | null; baseline: number | null; deltaPct: number | null };
type Win = [number, number];
export type Bucket = "morning" | "midday" | "evening" | "late";

export type ClinicalReport = {
  today: number;
  hasBaseline: boolean;
  consistency: { activeRecent: number; recentRate: Compare; active30: number; total30: number; longestGap: number };
  tasks: { rate: Compare; openOld: number; totalOld: number };
  rhythm: Record<Bucket, { recent: number | null; baseline: number | null }>;
  notes: { perDay: Compare; voiceShare: Compare };
  cadence: { itemsPerActiveDay: Compare };
  focus: { reactionMs: Compare; variabilityMs: Compare; falseStarts: Compare; checksRecent: number; checksBaseline: number };
  movedOver10: string[]; // مفاتيح المؤشرات التي تغيّرت بأكثر من 10%
};

const inWin = (day: number, w: Win) => day >= w[0] && day <= w[1];
const daysIn = (w: Win) => w[1] - w[0] + 1;
const avg = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

function cmp(recent: number | null, baseline: number | null): Compare {
  const deltaPct = recent !== null && baseline !== null && baseline !== 0 ? ((recent - baseline) / baseline) * 100 : null;
  return { recent, baseline, deltaPct };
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
  const today = Math.max(1, ...d.checkIns.map((c) => c.dayIndex), ...d.entries.map((e) => e.dayIndex));
  // الفترة كلها: الأرقام تصف ما سجّله المستخدم خلال الدورة، بلا مقارنة بين فترات
  const recentW: Win = [1, today];
  const baseW: Win | null = null;

  // أيام النشاط وعدد البنود في كل يوم (ملاحظات + مهام + حركات)
  const itemDays = new Map<number, number>();
  for (const e of d.entries) itemDays.set(e.dayIndex, (itemDays.get(e.dayIndex) ?? 0) + 1);
  for (const t of d.transactions) itemDays.set(t.dayIndex, (itemDays.get(t.dayIndex) ?? 0) + 1);

  const activeIn = (w: Win) => [...itemDays.keys()].filter((day) => inWin(day, w)).length;
  const rateIn = (w: Win) => activeIn(w) / daysIn(w);
  const recentRate = cmp(rateIn(recentW), baseW ? rateIn(baseW) : null);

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

  // المهام: معدل الإنجاز، والمتراكم = مهام من يومين أو أكثر ما زالت غير منجزة
  const taskRate = (w: Win | null) => {
    if (!w) return null;
    const ts = d.entries.filter((e) => e.kind === "task" && inWin(e.dayIndex, w));
    return ts.length ? ts.filter((t) => t.done).length / ts.length : null;
  };
  const oldTasks = d.entries.filter((e) => e.kind === "task" && e.dayIndex <= today - 2);

  // إيقاع اليوم: توزيع البنود على الفترات
  const stampsIn = (w: Win) => [
    ...d.entries.filter((e) => inWin(e.dayIndex, w)).map((e) => e.createdAt),
    ...d.transactions.filter((t) => inWin(t.dayIndex, w)).map((t) => t.createdAt),
  ];
  const shares = (w: Win | null) => {
    const counts: Record<Bucket, number> = { morning: 0, midday: 0, evening: 0, late: 0 };
    if (!w) return null;
    const ds = stampsIn(w);
    for (const x of ds) counts[bucketOf(x)]++;
    const out = {} as Record<Bucket, number | null>;
    for (const k of Object.keys(counts) as Bucket[]) out[k] = ds.length ? (counts[k] / ds.length) * 100 : null;
    return out;
  };
  const recentShares = shares(recentW);
  const baseShares = shares(baseW);
  const rhythm = {} as ClinicalReport["rhythm"];
  for (const k of ["morning", "midday", "evening", "late"] as Bucket[]) {
    rhythm[k] = { recent: recentShares?.[k] ?? null, baseline: baseShares?.[k] ?? null };
  }

  // الملاحظات: عددها اليومي، ونسبة الصوت منها
  const notesIn = (w: Win) => d.entries.filter((e) => e.kind === "note" && inWin(e.dayIndex, w));
  const notesPerDay = (w: Win) => notesIn(w).length / daysIn(w);
  const voiceShare = (w: Win | null) => {
    if (!w) return null;
    const ns = notesIn(w);
    return ns.length ? (ns.filter((n) => n.source === "voice").length / ns.length) * 100 : null;
  };

  // الوتيرة: البنود في كل يوم نشط
  const itemsPerActive = (w: Win | null) => {
    if (!w) return null;
    const days = [...itemDays].filter(([day]) => inWin(day, w));
    return days.length ? days.reduce((s, [, n]) => s + n, 0) / days.length : null;
  };

  // فحص التفاعل: المتوسط والتذبذب والضغطات المبكرة
  const focusIn = (w: Win | null) => (w ? d.focus.filter((f) => inWin(f.dayIndex, w)) : []);
  const focusAvg = (w: Win | null, key: "avgReactionMs" | "variabilityMs") => avg(focusIn(w).map((f) => f[key]));
  const focusFalse = (w: Win | null) => avg(focusIn(w).map((f) => f.falseStarts));

  const reactionMs = cmp(focusAvg(recentW, "avgReactionMs"), focusAvg(baseW, "avgReactionMs"));
  const variabilityMs = cmp(focusAvg(recentW, "variabilityMs"), focusAvg(baseW, "variabilityMs"));
  const falseStarts = cmp(focusFalse(recentW), focusFalse(baseW));

  const perDay = cmp(notesPerDay(recentW), baseW ? notesPerDay(baseW) : null);
  const voice = cmp(voiceShare(recentW), voiceShare(baseW));
  const cadence = cmp(itemsPerActive(recentW), itemsPerActive(baseW));
  const tasks = cmp(taskRate(recentW), taskRate(baseW));

  const moved: [string, Compare][] = [
    ["activeRate", recentRate],
    ["taskRate", tasks],
    ["notesPerDay", perDay],
    ["itemsPerActive", cadence],
    ["reaction", reactionMs],
    ["variability", variabilityMs],
    ["falseStarts", falseStarts],
    ["voiceShare", voice],
  ];
  const movedOver10 = moved
    .filter(([, c]) => c.deltaPct !== null && Math.abs(c.deltaPct) > 10)
    .map(([k]) => k);

  return {
    today,
    hasBaseline: !!baseW,
    consistency: { activeRecent: activeIn(recentW), recentRate, active30, total30, longestGap },
    tasks: {
      rate: tasks,
      openOld: oldTasks.filter((t) => !t.done).length,
      totalOld: oldTasks.length,
    },
    rhythm,
    notes: { perDay, voiceShare: voice },
    cadence: { itemsPerActiveDay: cadence },
    focus: {
      reactionMs,
      variabilityMs,
      falseStarts,
      checksRecent: focusIn(recentW).length,
      checksBaseline: focusIn(baseW).length,
    },
    movedOver10,
  };
}
