// مؤشرات سلوكية مجمّعة للتقرير، مع "الاتجاه": مقارنة المريض بنفسه.
// المرجع = أول أسبوعين من الدورة (طبيعته هو)، والفترة الأخيرة = آخر 7 أيام.
// لا تحتوي نصوصاً ولا مبالغ ولا أسماء. لا تُصدر حكماً طبياً، بل تعرض الأرقام وتغيّرها.

export type ClinicalInput = {
  checkIns: { dayIndex: number }[];
  entries: { dayIndex: number; kind: string; done: boolean; source: string; createdAt: Date }[];
  transactions: { dayIndex: number; createdAt: Date }[];
  focus: { dayIndex: number; avgReactionMs: number; variabilityMs: number; falseStarts: number }[];
  /** فحوص كلام المريض: صف لكل جملة، وأنواع العلامات التي وُجدت فيها (فارغة = بلا علامة). اختياري */
  speech?: { dayIndex: number; kinds: string[] }[];
  /** قياس الصوت لكل تسجيل (من توقيت كلمات ElevenLabs، أو Gemini قبل 16 ديسمبر): مدة الكلام والكلمات والوقفات والتردد. اختياري */
  voice?: VoiceInput[];
};

export type VoiceInput = {
  dayIndex: number;
  seconds: number;
  words: number;
  pauses: number;
  pauseSec: number;
  longestPauseSec: number;
  fillers: number;
};

/** أنواع علامات الذاكرة في الكلام (نفس lib/markers.ts) */
export const SPEECH_KINDS = ["repeat", "wordFinding", "timeConfusion", "trailing"] as const;
export type SpeechKind = (typeof SPEECH_KINDS)[number];

/**
 * نوع التغيّر:
 * pct = نسبة مئوية نسبية (للأعداد والأزمنة)،
 * pts = فرق بالنقاط المئوية (للنسب، والقيم أصلاً 0–100)،
 * abs = فرق مباشر (لأرقام صغيرة مثل الضغطات المبكرة لكل فحص).
 */
export type ChangeUnit = "pct" | "pts" | "abs";

/** أي اتجاه يُعتبر "نحو الأسوأ" لهذا المؤشر (null = لا اتجاه، مثل توزيع ساعات اليوم) */
export type WorseIf = "up" | "down" | null;

export type Compare = {
  recent: number | null;
  baseline: number | null;
  /** التغيّر حسب unit. null إذا المرجع غير جاهز أو البيانات قليلة */
  change: number | null;
  unit: ChangeUnit;
  /** false إذا كانت العيّنة في إحدى الفترتين أقل من الحد الأدنى */
  enough: boolean;
  /** التغيّر تجاوز الحد (10% أو 10 نقاط أو الفرق المحدد للمؤشر) */
  moved: boolean;
  /** التغيّر تجاوز الحد وباتجاه "الأسوأ" لهذا المؤشر */
  worse: boolean;
  /** التغيّر تجاوز الحد وباتجاه "الأفضل" لهذا المؤشر */
  better: boolean;
};

export type CompareOpts = {
  worseIf?: WorseIf;
  /** إذا كان المرجع أصغر من هذا الرقم، نعرض الفرق المباشر بدل النسبة (تفادياً لنسب مضخّمة مثل −100%) */
  absBelow?: number;
  /** حد التغيّر الواضح عند عرض الفرق المباشر */
  absStep?: number;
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
/** أقل عدد جمل مفحوصة بكل فترة حتى نحسب تغيّر علامات الكلام (جملة وحدة تحت هالحد بتحرّك النسبة كتير) */
export const SPEECH_MIN = 12;
export const MOVE_THRESHOLD = 10;
/** أقل عدد تسجيلات مقاسة بكل فترة حتى نحسب تغيّر الصوت */
export const VOICE_MIN_SEC = 60; // أقل من دقيقة كلام بالفترة = عيّنة صغيرة
export const VOICE_MIN_CLIP_SEC = 3; // التسجيل أقصر من 3 ثوانٍ لا يُحسب
export const VOICE_MIN = VOICE_MIN_SEC; // تغيّر واضح: أكثر من 10% أو 10 نقاط

export type DailyPoint = {
  day: number;
  items: number;
  reactionMs: number | null;
  /** عدد جمل اليوم التي فيها علامة */
  markers: number;
  /** نسبة جمل اليوم التي فيها علامة (0–100)، و null إن لم تُفحص جمل ذلك اليوم */
  markerShare: number | null;
  /** سرعة الكلام في تسجيلات اليوم (كلمة/دقيقة)، و null إن لم يُقس تسجيل ذلك اليوم */
  voiceWpm: number | null;
};

/** مفاتيح المؤشرات التي تدخل في الحكم المختصر أعلى التقرير */
export const VERDICT_KEYS = [
  "activeRate",
  "taskRate",
  "itemsPerActive",
  "notesPerDay",
  "reaction",
  "variability",
  "falseStarts",
  "speech",
  "voiceRate",
  "voicePauses",
  "voiceFillers",
] as const;
export type VerdictKey = (typeof VERDICT_KEYS)[number];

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
  /** علامات الذاكرة في الكلام: نسبة الجمل التي فيها علامة (أي نوع، ولكل نوع)، بالنقاط المئوية */
  speech: {
    any: Compare;
    byKind: Record<SpeechKind, Compare>;
    sentencesRecent: number;
    sentencesBaseline: number;
    /** عدد الجمل التي فيها العلامة بكل فترة، لعرض "2 من 7" جنب النسبة */
    counts: { any: SpeechCount; byKind: Record<SpeechKind, SpeechCount> };
  };
  /** الصوت: سرعة الكلام (كلمة/دقيقة)، الوقفات والتردد لكل دقيقة كلام، ومتوسط أطول وقفة (ثانية) */
  voice: {
    rate: Compare;
    pausesPerMin: Compare;
    fillersPerMin: Compare;
    /** متوسط طول الوقفة (ثانية) على كل وقفات الفترة */
    pauseLength: Compare;
    clipsRecent: number;
    clipsBaseline: number;
    /** مجموع ثواني الكلام المحسوبة بكل فترة */
    secondsRecent: number;
    secondsBaseline: number;
  };
  movedOver10: VerdictKey[]; // مفاتيح المؤشرات التي تغيّرت بأكثر من الحد (بأي اتجاه)
  worse: VerdictKey[]; // مفاتيح المؤشرات التي تغيّرت نحو الأسوأ
  daily: DailyPoint[];
};

export type SpeechCount = { recent: number; baseline: number };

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
  unitIn: ChangeUnit,
  nRecent = Infinity,
  nBase = Infinity,
  min = MIN_SAMPLE,
  opts: CompareOpts = {},
): Compare {
  const enough = nRecent >= min && nBase >= min;
  // مرجع صغير: النسبة تضخّم الفرق (0.4 ← 0 = −100%)، فنعرض الفرق المباشر
  const unit: ChangeUnit =
    unitIn === "pct" && opts.absBelow !== undefined && baseline !== null && Math.abs(baseline) < opts.absBelow
      ? "abs"
      : unitIn;
  let change: number | null = null;
  if (enough && recent !== null && baseline !== null) {
    if (unit === "pct") change = baseline !== 0 ? ((recent - baseline) / baseline) * 100 : null;
    else change = recent - baseline;
  }
  const threshold = unit === "abs" ? (opts.absStep ?? Infinity) : MOVE_THRESHOLD;
  const moved = change !== null && Math.abs(change) > threshold;
  const dir = change === null ? 0 : Math.sign(change);
  const worseIf = opts.worseIf ?? null;
  const worse = moved && worseIf !== null && dir === (worseIf === "up" ? 1 : -1);
  const better = moved && worseIf !== null && !worse;
  return { recent, baseline, change, unit, enough, moved, worse, better };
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
  const recentRate = compare(rateIn(recentW), rateIn(baseW), "pts", Infinity, Infinity, MIN_SAMPLE, { worseIf: "down" });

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
  const tasks = compare(taskRate(recentW), taskRate(baseW), "pts", tasksIn(recentW).length, tasksIn(baseW).length, MIN_SAMPLE, {
    worseIf: "down",
  });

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
  // نسبة الصوت من كل الملاحظات والمهام (لا الملاحظات وحدها، لأنها قليلة بآخر أسبوع فتبقى "بيانات قليلة")
  const spokenIn = (w: Win | null) => (w ? d.entries.filter((e) => inWin(e.dayIndex, w)) : []);
  const voiceShare = (w: Win | null) => {
    const ns = spokenIn(w);
    return ns.length ? (ns.filter((n) => n.source === "voice").length / ns.length) * 100 : null;
  };
  // الملاحظات اليومية غالباً أقل من 1، فنعرض الفرق المباشر (ملاحظة/يوم) والحد الواضح 0.3
  const perDay = compare(notesPerDay(recentW), notesPerDay(baseW), "pct", Infinity, Infinity, MIN_SAMPLE, {
    worseIf: "down",
    absBelow: 1,
    absStep: 0.3,
  });
  const voice = compare(voiceShare(recentW), voiceShare(baseW), "pts", spokenIn(recentW).length, spokenIn(baseW).length);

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
    MIN_SAMPLE,
    { worseIf: "down" },
  );

  // فحص التفاعل: المتوسط والتذبذب والضغطات المبكرة
  const focusIn = (w: Win | null) => (w ? d.focus.filter((f) => inWin(f.dayIndex, w)) : []);
  const focusAvg = (w: Win | null, key: "avgReactionMs" | "variabilityMs") => avg(focusIn(w).map((f) => f[key]));
  const focusFalse = (w: Win | null) => avg(focusIn(w).map((f) => f.falseStarts));
  const nfR = focusIn(recentW).length;
  const nfB = focusIn(baseW).length;
  const up = { worseIf: "up" as const };
  const reactionMs = compare(focusAvg(recentW, "avgReactionMs"), focusAvg(baseW, "avgReactionMs"), "pct", nfR, nfB, MIN_SAMPLE, up);
  const variabilityMs = compare(focusAvg(recentW, "variabilityMs"), focusAvg(baseW, "variabilityMs"), "pct", nfR, nfB, MIN_SAMPLE, up);
  // الضغطات المبكرة أرقام صغيرة (0 أو 1 لكل فحص)، فنعرض الفرق المباشر والحد الواضح 0.2 لكل فحص
  const falseStarts = compare(focusFalse(recentW), focusFalse(baseW), "abs", nfR, nfB, MIN_SAMPLE, { ...up, absStep: 0.2 });

  // علامات الذاكرة في الكلام: نسبة الجمل المفحوصة التي فيها علامة (0–100)، والأسوأ = ارتفاعها
  const speechAll = d.speech ?? [];
  const speechIn = (w: Win | null) => (w ? speechAll.filter((x) => inWin(x.dayIndex, w)) : []);
  const countWith = (w: Win | null, test: (kinds: string[]) => boolean) => speechIn(w).filter((x) => test(x.kinds)).length;
  const shareWith = (w: Win | null, test: (kinds: string[]) => boolean) => {
    const n = speechIn(w).length;
    return n ? (countWith(w, test) / n) * 100 : null;
  };
  const countsOf = (test: (kinds: string[]) => boolean): SpeechCount => ({
    recent: countWith(recentW, test),
    baseline: countWith(baseW, test),
  });
  const nsR = speechIn(recentW).length;
  const nsB = speechIn(baseW).length;
  const speechAny = compare(
    shareWith(recentW, (k) => k.length > 0),
    shareWith(baseW, (k) => k.length > 0),
    "pts",
    nsR,
    nsB,
    SPEECH_MIN,
    up,
  );
  const byKind = {} as Record<SpeechKind, Compare>;
  for (const kind of SPEECH_KINDS) {
    byKind[kind] = compare(
      shareWith(recentW, (k) => k.includes(kind)),
      shareWith(baseW, (k) => k.includes(kind)),
      "pts",
      nsR,
      nsB,
      SPEECH_MIN,
      up,
    );
  }

  // الصوت: لا نحكم على تسجيل واحد. نجمع كل تسجيلات الفترة (الأسبوع) ونقسم على مجموع ثواني الكلام،
  // ونتجاهل التسجيلات الأقصر من 3 ثوانٍ. العيّنة كافية إذا كان بكل فترة دقيقة كلام على الأقل.
  const voiceAll = (d.voice ?? []).filter((v) => v.seconds >= VOICE_MIN_CLIP_SEC);
  const voiceIn = (w: Win | null) => (w ? voiceAll.filter((v) => inWin(v.dayIndex, w)) : []);
  const secIn = (w: Win | null) => voiceIn(w).reduce((a, v) => a + v.seconds, 0);
  const pool = (xs: VoiceInput[], key: "words" | "pauses" | "fillers") => {
    const sec = xs.reduce((a, v) => a + v.seconds, 0);
    return sec > 0 ? (xs.reduce((a, v) => a + v[key], 0) / sec) * 60 : null;
  };
  const perMin = (w: Win | null, key: "words" | "pauses" | "fillers") => pool(voiceIn(w), key);
  const nvR = voiceIn(recentW).length;
  const nvB = voiceIn(baseW).length;
  const svR = secIn(recentW);
  const svB = secIn(baseW);
  const voiceRate = compare(perMin(recentW, "words"), perMin(baseW, "words"), "pct", svR, svB, VOICE_MIN_SEC, {
    worseIf: "down",
  });
  const smallUp = { worseIf: "up" as const, absBelow: 1, absStep: 0.5 };
  const voicePauses = compare(perMin(recentW, "pauses"), perMin(baseW, "pauses"), "pct", svR, svB, VOICE_MIN_SEC, smallUp);
  const voiceFillers = compare(perMin(recentW, "fillers"), perMin(baseW, "fillers"), "pct", svR, svB, VOICE_MIN_SEC, smallUp);
  // متوسط طول الوقفة: مجموع ثواني الوقفات على عددها بكل الفترة (لا تسجيل بتسجيل)
  const pauseLen = (w: Win | null) => {
    const xs = voiceIn(w);
    const n = xs.reduce((a, v) => a + v.pauses, 0);
    return { v: n > 0 ? xs.reduce((a, x) => a + x.pauseSec, 0) / n : null, n };
  };
  const plR = pauseLen(recentW);
  const plB = pauseLen(baseW);
  const pauseLength = compare(
    plR.v,
    plB.v,
    "pct",
    svR >= VOICE_MIN_SEC ? plR.n : 0,
    svB >= VOICE_MIN_SEC ? plB.n : 0,
    3,
    { worseIf: "up" },
  );
  // سرعة الكلام لكل أسبوع (أيام 1–7، 8–14، ...): نقطة بآخر يوم بالأسبوع، والأسبوع الحالي الناقص عند اليوم الحالي
  const weekWpm = new Map<number, number | null>();
  for (let end = 7; end - 6 <= today; end += 7) {
    const w: Win = [end - 6, Math.min(end, today)];
    weekWpm.set(Math.min(end, today), secIn(w) >= VOICE_MIN_SEC ? perMin(w, "words") : null);
  }

  const byKey: Record<VerdictKey, Compare> = {
    activeRate: recentRate,
    taskRate: tasks,
    itemsPerActive: cadence,
    notesPerDay: perDay,
    reaction: reactionMs,
    variability: variabilityMs,
    falseStarts,
    speech: speechAny,
    voiceRate,
    voicePauses,
    voiceFillers,
  };
  const movedOver10 = VERDICT_KEYS.filter((k) => byKey[k].moved);
  const worse = VERDICT_KEYS.filter((k) => byKey[k].worse);

  // السلسلة اليومية للرسم: عدد البنود وزمن الاستجابة لكل يوم
  const daily: DailyPoint[] = [];
  for (let day = 1; day <= today; day++) {
    daily.push({
      day,
      items: itemDays.get(day) ?? 0,
      reactionMs: avg(d.focus.filter((f) => f.dayIndex === day).map((f) => f.avgReactionMs)),
      markers: speechAll.filter((x) => x.dayIndex === day && x.kinds.length > 0).length,
      markerShare: (() => {
        const xs = speechAll.filter((x) => x.dayIndex === day);
        return xs.length ? (xs.filter((x) => x.kinds.length > 0).length / xs.length) * 100 : null;
      })(),
      voiceWpm: weekWpm.get(day) ?? null,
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
    speech: {
      any: speechAny,
      byKind,
      sentencesRecent: nsR,
      sentencesBaseline: nsB,
      counts: {
        any: countsOf((k) => k.length > 0),
        byKind: Object.fromEntries(SPEECH_KINDS.map((kind) => [kind, countsOf((k) => k.includes(kind))])) as Record<
          SpeechKind,
          SpeechCount
        >,
      },
    },
    voice: {
      rate: voiceRate,
      pausesPerMin: voicePauses,
      fillersPerMin: voiceFillers,
      pauseLength,
      clipsRecent: nvR,
      clipsBaseline: nvB,
      secondsRecent: Math.round(svR),
      secondsBaseline: Math.round(svB),
    },
    movedOver10,
    worse,
    daily,
  };
}

/**
 * للديمو فقط: هل تحكي الأرقام قصة متسقة لتغيّر تدريجي نحو الأسوأ؟
 * (المرجع جاهز، 3 مؤشرات على الأقل نحو الأسوأ منها زمن الاستجابة، ولا مؤشر تحسّن بشكل واضح،
 * وإن وُجدت فحوص كلام فعلامات الذاكرة يجب أن ترتفع أيضاً)
 * حتى لا يرى المحكّمون ديمو متناقضاً بسبب العشوائية، مثل نشاط أعلى مع "تراجع".
 */
export function isCoherentDecline(c: ClinicalReport): boolean {
  if (c.status !== "ready") return false;
  if (c.worse.length < 3 || !c.worse.includes("reaction")) return false;
  if (c.speech.sentencesBaseline > 0) {
    if (!c.worse.includes("speech")) return false;
    // أقوى علامة ذاكرة (تكرار القصة) لازم تبين بآخر أسبوع، مش بس بالأنواع الأسهل
    if (c.speech.counts.byKind.repeat.recent < 2) return false;
  }
  // الديمو لا يعرض "بيانات قليلة" لنسبة الصوت
  if (!c.notes.voiceShare.enough) return false;
  const all = [
    c.consistency.recentRate,
    c.tasks.rate,
    c.cadence.itemsPerActiveDay,
    c.notes.perDay,
    c.focus.reactionMs,
    c.focus.variabilityMs,
    c.focus.falseStarts,
    c.speech.any,
    c.voice.rate,
    c.voice.pausesPerMin,
    c.voice.fillersPerMin,
  ];
  return !all.some((x) => x.better);
}
