// توليد بيانات الديمو لدورة كاملة، بلا قاعدة بيانات (حتى يمكن اختبارها).
// النمط: أول أسبوعين طبيعيان ومستقران، ثم تغيّر تدريجي يبدأ بعد اليوم 17
// (استجابة أبطأ وأكثر تذبذباً، إنجاز مهام أقل، أيام انقطاع أكثر، وتسجيل متأخر في اليوم)
// حتى يرى الطبيب في الديمو كيف يُظهر "الاتجاه" التغيّر عن طبيعة المريض نفسه.

const DAY_MS = 24 * 60 * 60 * 1000;

const TASK_TEXTS = [
  "Call the supplier at 10am",
  "Review the monthly sales report before noon",
  "Send the budget file to Mr. Khalid",
  "Team meeting with the manager on Thursday",
  "Prepare the client proposal for next week",
  "Finish the project timeline this week",
];
const NOTE_TEXTS = [
  "The office was busy today with many meetings",
  "Still waiting for a reply from finance",
  "A colleague helped me with the new file",
  "Needed more focus after lunch",
];
const MONEY = [
  { kind: "expense", amount: 5, category: "food", note: "coffee with colleagues" },
  { kind: "expense", amount: 12, category: "transport", note: "taxi to the office" },
  { kind: "expense", amount: 40, category: "bills", note: "internet bill" },
  { kind: "expense", amount: 25, category: "health", note: "pharmacy" },
  { kind: "income", amount: 150, category: "other", note: "project payment received" },
];

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** آخر يوم "طبيعي" قبل أن يبدأ التغيّر التدريجي في الديمو */
export const DEMO_DRIFT_FROM = 17;

/** شدة التغيّر في يوم معيّن: 0 حتى اليوم 17، ثم تزيد خطياً إلى 1 في آخر يوم */
export function demoDrift(day: number, days: number): number {
  return clamp((day - DEMO_DRIFT_FROM) / (days - DEMO_DRIFT_FROM), 0, 1);
}

export type SimData = {
  checkIns: { cycleId: string; dayIndex: number; sleep: number; pressure: number }[];
  entries: { cycleId: string; dayIndex: number; text: string; source: string; kind: string; done: boolean; createdAt: Date }[];
  transactions: {
    cycleId: string; dayIndex: number; kind: string; amount: number; category: string; note: string; createdAt: Date;
  }[];
  focusChecks: { cycleId: string; dayIndex: number; avgReactionMs: number; variabilityMs: number; falseStarts: number }[];
  planActivities: { cycleId: string; dayIndex: number; module: string }[];
};

export function generateCycleData(opts: {
  cycleId: string;
  startedAt: Date;
  days: number;
  withBreathing: boolean;
  rand?: () => number;
}): SimData {
  const { cycleId, startedAt, days, withBreathing } = opts;
  const rand = opts.rand ?? Math.random;
  const pick = <T,>(xs: T[]): T => xs[Math.floor(rand() * xs.length)];
  const out: SimData = { checkIns: [], entries: [], transactions: [], focusChecks: [], planActivities: [] };

  for (let day = 1; day <= days; day++) {
    const dayStart = startedAt.getTime() + (day - 1) * DAY_MS;
    const drift = demoDrift(day, days);
    const sleep = clamp(Math.round(2 + (rand() - 0.5) * 2), 1, 3);
    const pressure = clamp(Math.round(2 + (rand() - 0.5) * 2), 1, 3);
    out.checkIns.push({ cycleId, dayIndex: day, sleep, pressure });
    if (withBreathing && rand() < 0.6) out.planActivities.push({ cycleId, dayIndex: day, module: "breathing_20s" });

    // فحص التفاعل: تحسّن طفيف بالتعوّد، ويتأثر بالنوم والضغط، ثم يبطؤ ويتذبذب مع التغيّر التدريجي
    if (rand() < 0.7) {
      const poorSleep = 3 - sleep;
      const highPressure = pressure - 2;
      out.focusChecks.push({
        cycleId,
        dayIndex: day,
        avgReactionMs: Math.round(
          390 - day * 0.3 + poorSleep * 25 + highPressure * 20 + drift * 110 + (rand() - 0.5) * 40,
        ),
        variabilityMs: Math.round(28 + poorSleep * 10 + highPressure * 6 + drift * 18 + rand() * 12),
        falseStarts: rand() < 0.15 + highPressure * 0.1 + drift * 0.15 ? 1 : 0,
      });
    }

    // بعض الأيام بلا نشاط، وتزيد أيام الانقطاع مع التغيّر
    if (rand() > 0.85 - drift * 0.2) continue;

    // عدد البنود يتأثر بالنوم وضغط العمل، ويقل مع التغيّر
    const items = clamp(
      Math.round(2 + (sleep - 2) * 0.5 - (pressure - 2) * 0.5 - drift * 0.7 + (rand() - 0.5) * 2),
      1,
      5,
    );
    // التسجيل يتأخر في اليوم مع التغيّر
    const startHour = 8 + Math.round(drift * 4);
    for (let k = 0; k < items; k++) {
      const createdAt = new Date(dayStart + (startHour + k) * 3600 * 1000);
      const roll = rand();
      if (roll < 0.5) {
        out.entries.push({
          cycleId, dayIndex: day, text: pick(TASK_TEXTS), source: "text", kind: "task",
          // نسبة الإنجاز تتأثر بالنوم وضغط العمل، وتنخفض مع التغيّر
          done: rand() < clamp(0.65 + 0.1 * (sleep - 2) - 0.1 * (pressure - 2) - 0.45 * drift, 0.1, 0.95),
          createdAt,
        });
      } else if (roll < 0.75) {
        out.entries.push({
          cycleId, dayIndex: day, text: pick(NOTE_TEXTS), source: "voice", kind: "note", done: false, createdAt,
        });
      } else {
        const m = pick(MONEY);
        out.transactions.push({ cycleId, dayIndex: day, kind: m.kind, amount: m.amount, category: m.category, note: m.note, createdAt });
      }
    }
  }
  return out;
}

/**
 * يولّد ديمو "متسق القصة": يعيد التوليد حتى يقبله accept (مثلاً isCoherentDecline)،
 * بحد أقصى tries محاولة، ثم يعيد آخر محاولة. التوليد سريع ولا يمس قاعدة البيانات.
 */
export function generateDemoData(
  opts: Parameters<typeof generateCycleData>[0],
  accept: (d: SimData) => boolean,
  tries = 200,
): { data: SimData; tries: number } {
  let data = generateCycleData(opts);
  for (let i = 1; i <= tries; i++) {
    if (i > 1) data = generateCycleData(opts);
    if (accept(data)) return { data, tries: i };
  }
  return { data, tries };
}
