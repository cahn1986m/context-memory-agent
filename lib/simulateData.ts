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
  "My son Omar visited in the evening and brought sweets",
  "Had lunch with Sara from the design team, she is moving to Abu Dhabi",
  "The new manager asked me to lead the Thursday presentation",
  "My sister called, her daughter got into medical school",
];

// جمل فيها علامات ذاكرة (بيانات محاكاة). quote = الكلمات التي تُظهر العلامة كما هي في الجملة
type MarkerText = { text: string; quote: string };
const WORD_FINDING_NOTES: MarkerText[] = [
  { text: "Left the, what's it called, the charger at the office", quote: "what's it called" },
  { text: "Couldn't find the thing you open the files cabinet with", quote: "the thing you open the files cabinet with" },
  { text: "Talked to the man from, you know, that place with the papers", quote: "you know, that place with the papers" },
];
const WORD_FINDING_TASKS: MarkerText[] = [
  { text: "Bring the thing for the projector to the meeting", quote: "the thing for the projector" },
  { text: "Ask Khalid about the, what's it called, the budget file", quote: "what's it called" },
];
const TIME_NOTES: MarkerText[] = [
  { text: "Is it Thursday today? I thought the presentation was today", quote: "Is it Thursday today?" },
  { text: "Not sure what day it is, the week feels mixed up", quote: "Not sure what day it is" },
];
const TIME_TASKS: MarkerText[] = [
  { text: "What day is the team meeting? Ask the manager", quote: "What day is the team meeting?" },
];
const TRAILING_NOTES: MarkerText[] = [
  { text: "Wanted to tell Sara about the... never mind", quote: "never mind" },
  { text: "Went to the bank and then the... I forgot what I was saying", quote: "I forgot what I was saying" },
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

export type SimMarker = { kind: "repeat" | "wordFinding" | "timeConfusion" | "trailing"; quote: string };

export type SimData = {
  checkIns: { cycleId: string; dayIndex: number; sleep: number; pressure: number }[];
  entries: { cycleId: string; dayIndex: number; text: string; source: string; kind: string; done: boolean; createdAt: Date }[];
  transactions: {
    cycleId: string; dayIndex: number; kind: string; amount: number; category: string; note: string; createdAt: Date;
  }[];
  focusChecks: { cycleId: string; dayIndex: number; avgReactionMs: number; variabilityMs: number; falseStarts: number }[];
  planActivities: { cycleId: string; dayIndex: number; module: string }[];
  /** فحص كلام لكل جملة (بند)، و entryIndex = رقم الملاحظة/المهمة في entries إن وُجدت */
  speechChecks: { cycleId: string; dayIndex: number; source: string; markers: SimMarker[]; entryIndex: number | null }[];
};

/** احتمال أن تحمل الجملة علامة ذاكرة: نادر في أول أسبوعين، ويرتفع مع التغيّر التدريجي */
export function demoMarkerChance(drift: number): number {
  return 0.04 + drift * 0.5;
}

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
  const out: SimData = { checkIns: [], entries: [], transactions: [], focusChecks: [], planActivities: [], speechChecks: [] };
  // الملاحظات السابقة للمريض (لتكرار القصة نفسها لاحقاً)
  const pastNotes: { day: number; text: string }[] = [];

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
      // هل تحمل هذه الجملة علامة ذاكرة؟ (للملاحظات والمهام فقط، لا للمبالغ)
      const marked = rand() < demoMarkerChance(drift);
      if (roll < 0.5) {
        let text = pick(TASK_TEXTS);
        const markers: SimMarker[] = [];
        if (marked) {
          const m = rand() < 0.6 ? { kind: "wordFinding" as const, t: pick(WORD_FINDING_TASKS) } : { kind: "timeConfusion" as const, t: pick(TIME_TASKS) };
          text = m.t.text;
          markers.push({ kind: m.kind, quote: m.t.quote });
        }
        // بعض المهام تُقال بالصوت أيضاً
        const taskSource = rand() < 0.4 ? "voice" : "text";
        out.entries.push({
          cycleId, dayIndex: day, text, source: taskSource, kind: "task",
          // نسبة الإنجاز تتأثر بالنوم وضغط العمل، وتنخفض مع التغيّر
          done: rand() < clamp(0.65 + 0.1 * (sleep - 2) - 0.1 * (pressure - 2) - 0.45 * drift, 0.1, 0.95),
          createdAt,
        });
        out.speechChecks.push({ cycleId, dayIndex: day, source: taskSource, markers, entryIndex: out.entries.length - 1 });
      } else if (roll < 0.75) {
        let text = pick(NOTE_TEXTS);
        const markers: SimMarker[] = [];
        if (marked) {
          const r = rand();
          // تكرار القصة: نفس ملاحظة من آخر 3 أيام، كأنها جديدة
          const recentStory = pastNotes.filter((n) => n.day >= day - 2 && NOTE_TEXTS.indexOf(n.text) >= 4);
          if (r < 0.35 && recentStory.length) {
            text = recentStory[Math.floor(rand() * recentStory.length)].text;
            markers.push({ kind: "repeat", quote: text.split(" ").slice(0, 8).join(" ") });
          } else {
            const pool = r < 0.6 ? WORD_FINDING_NOTES : r < 0.8 ? TIME_NOTES : TRAILING_NOTES;
            const kind = r < 0.6 ? "wordFinding" : r < 0.8 ? "timeConfusion" : "trailing";
            const t = pick(pool);
            text = t.text;
            markers.push({ kind, quote: t.quote });
          }
        }
        out.entries.push({
          cycleId, dayIndex: day, text, source: "voice", kind: "note", done: false, createdAt,
        });
        out.speechChecks.push({ cycleId, dayIndex: day, source: "voice", markers, entryIndex: out.entries.length - 1 });
        if (!markers.length) pastNotes.push({ day, text });
      } else {
        const m = pick(MONEY);
        out.transactions.push({ cycleId, dayIndex: day, kind: m.kind, amount: m.amount, category: m.category, note: m.note, createdAt });
        out.speechChecks.push({ cycleId, dayIndex: day, source: "text", markers: [], entryIndex: null });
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
