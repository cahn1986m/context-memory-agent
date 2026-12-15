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
// قصص من حياة المريض: هي التي يعيدها لاحقاً كأنها جديدة (علامة التكرار)
export const STORY_TEXTS = [
  "My son Omar visited in the evening and brought sweets",
  "Had lunch with Sara from the design team, she is moving to Abu Dhabi",
  "The new manager asked me to lead the Thursday presentation",
  "My sister called, her daughter got into medical school",
  "Met my old friend Hassan at the mall, we studied together in college",
  "Our neighbor's cat had four kittens this week",
  "My brother is planning a trip to Oman with his family",
  "Found my father's old watch while cleaning the cupboard",
];
// جمل يومية عادية من المفكرة الصوتية (روتين، وليست تكراراً)
const DIARY_TEXTS = [
  "Woke up early and had breakfast with my wife",
  "Walked for twenty minutes after work",
  "Cooked lentil soup for dinner tonight",
  "Watched the football match with my brother",
  "Paid the electricity bill on the app",
  "The traffic on the way home was heavy",
  "Read a few pages of my book before sleeping",
  "Called my mother, she is feeling better",
  "Bought fruit and bread from the market",
  "Fixed the kitchen tap myself",
  "Helped my daughter with her math homework",
  "Took my car for an oil change",
];

// جمل فيها علامات ذاكرة (بيانات محاكاة). quote = الكلمات التي تُظهر العلامة كما هي في الجملة
type MarkerText = { text: string; quote: string };
const WORD_FINDING_NOTES: MarkerText[] = [
  { text: "Left the, what's it called, the charger at the office", quote: "what's it called" },
  { text: "Couldn't find the thing you open the filing cabinet with", quote: "the thing you open the filing cabinet with" },
  { text: "Talked to the man from, you know, that place with the papers", quote: "you know, that place with the papers" },
  { text: "Put the milk in the, the cold box, the white thing", quote: "the cold box, the white thing" },
  { text: "Lost the small thing for the TV again", quote: "the small thing for the TV" },
];
const WORD_FINDING_TASKS: MarkerText[] = [
  { text: "Bring the thing for the projector to the meeting", quote: "the thing for the projector" },
  { text: "Ask Khalid about the, what's it called, the budget file", quote: "what's it called" },
];
const TIME_NOTES: MarkerText[] = [
  { text: "Is it Thursday today? I thought the presentation was today", quote: "Is it Thursday today?" },
  { text: "Not sure what day it is, the week feels mixed up", quote: "Not sure what day it is" },
  { text: "Got dressed for work, then remembered it is Friday", quote: "then remembered it is Friday" },
  { text: "Thought it was morning when I woke up, but it was evening", quote: "Thought it was morning" },
];
const TIME_TASKS: MarkerText[] = [
  { text: "Meeting with the manager tomorrow, or was it today?", quote: "or was it today?" },
];
// الاقتباس هو الجملة كاملة، حتى يشوف الطبيب وين انقطعت
const TRAILING_NOTES: MarkerText[] = [
  { text: "Wanted to tell Sara about the... never mind", quote: "Wanted to tell Sara about the... never mind" },
  { text: "Went to the bank and then the... I forgot what I was saying", quote: "Went to the bank and then the... I forgot what I was saying" },
  { text: "My brother said that the... where was I", quote: "My brother said that the... where was I" },
  { text: "Tomorrow I need to call the... what was I saying", quote: "Tomorrow I need to call the... what was I saying" },
  { text: "At the meeting the manager asked about the...", quote: "At the meeting the manager asked about the..." },
  { text: "I was going to buy the... forget it", quote: "I was going to buy the... forget it" },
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

export type SimMarker = {
  kind: "repeat" | "wordFinding" | "timeConfusion" | "trailing";
  quote: string;
  /** للتكرار: المرة السابقة التي حُكيت فيها القصة، وعمرها بالأيام */
  earlier?: { quote: string; daysAgo: number };
};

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
  /** قياس الصوت لكل جملة مسجّلة بالصوت (يُضاف بـ addDemoVoice)، و entryIndex = رقمها في entries */
  voiceChecks?: SimVoice[];
};

export type SimVoice = {
  cycleId: string;
  dayIndex: number;
  entryIndex: number;
  seconds: number;
  words: number;
  pauses: number;
  pauseSec: number;
  longestPauseSec: number;
  fillers: number;
  restarts: number;
  note: string;
};

/** احتمال أن تحمل الجملة علامة ذاكرة: نادر في أول أسبوعين، ويرتفع مع التغيّر التدريجي */
export function demoMarkerChance(drift: number): number {
  return 0.03 + drift * 0.32;
}

/** احتمال أن يقطع المريض جملة من مفكرته بنصها */
export function demoCutChance(drift: number): number {
  return 0.01 + drift * 0.14;
}

/** عدد جمل المفكرة الصوتية في اليوم النشط: 3–5 في البداية، وتقل قليلاً مع التغيّر */
export function demoDiaryCount(drift: number, r: number): number {
  return clamp(Math.round(4 - drift * 1.2 + (r - 0.5) * 2), 2, 5);
}

export function generateCycleData(opts: {
  cycleId: string;
  startedAt: Date;
  days: number;
  withBreathing: boolean;
  rand?: () => number;
  /** أرقام منفصلة لجمل "يقطع الجملة بنصها"، حتى لا تتغير بقية الديمو الثابت */
  cutRand?: () => number;
}): SimData {
  const { cycleId, startedAt, days, withBreathing } = opts;
  const rand = opts.rand ?? Math.random;
  const cutRand = opts.cutRand ?? rand;
  const pick = <T,>(xs: T[]): T => xs[Math.floor(rand() * xs.length)];
  const out: SimData = { checkIns: [], entries: [], transactions: [], focusChecks: [], planActivities: [], speechChecks: [] };
  // الملاحظات السابقة للمريض (لتكرار القصة نفسها لاحقاً)
  const pastNotes: { day: number; text: string }[] = [];

  for (let day = 1; day <= days; day++) {
    // منتصف ليل الإمارات (UTC+4) لليوم، حتى تقع الأوقات في ساعات اليوم الصحيحة بتقسيم اليوم
    const UAE_MS = 4 * 3600 * 1000;
    const dayStart = Math.floor((startedAt.getTime() + UAE_MS) / DAY_MS) * DAY_MS - UAE_MS + (day - 1) * DAY_MS;
    const drift = demoDrift(day, days);
    const sleep = clamp(Math.round(2 + (rand() - 0.5) * 2), 1, 3);
    const pressure = clamp(Math.round(2 + (rand() - 0.5) * 2), 1, 3);
    out.checkIns.push({ cycleId, dayIndex: day, sleep, pressure });
    // الرقم يُسحب دائماً حتى تبقى بقية البيانات نفسها بخطة فيها تنفس أو بدونه (الديمو الثابت)
    const breathed = rand() < 0.6;
    if (withBreathing && breathed) out.planActivities.push({ cycleId, dayIndex: day, module: "breathing_20s" });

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
          const recentStory = pastNotes.filter((n) => n.day >= day - 2 && STORY_TEXTS.includes(n.text));
          if (r < 0.35 && recentStory.length) {
            const told = recentStory[Math.floor(rand() * recentStory.length)];
            text = told.text;
            markers.push({ kind: "repeat", quote: text, earlier: { quote: told.text, daysAgo: day - told.day } });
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

    // المفكرة الصوتية: 3–5 جمل قصيرة مساءً بصوت المريض، وهي أغلب ما يفحصه Claude
    const nDiary = demoDiaryCount(drift, rand());
    for (let k = 0; k < nDiary; k++) {
      const createdAt = new Date(dayStart + (20 * 60 + k * 4) * 60 * 1000);
      const markers: SimMarker[] = [];
      let text: string;
      if (rand() < demoMarkerChance(drift)) {
        const r = rand();
        // قصة حكاها بآخر 3 أيام، يعيدها كأنها جديدة
        const told = pastNotes.filter((n) => n.day >= day - 2 && n.day < day && STORY_TEXTS.includes(n.text));
        if (r < 0.4 && told.length) {
          const first = told[Math.floor(rand() * told.length)];
          text = first.text;
          markers.push({ kind: "repeat", quote: text, earlier: { quote: first.text, daysAgo: day - first.day } });
        } else {
          const kind: SimMarker["kind"] = r < 0.7 ? "wordFinding" : r < 0.88 ? "timeConfusion" : "trailing";
          const t = pick(kind === "wordFinding" ? WORD_FINDING_NOTES : kind === "timeConfusion" ? TIME_NOTES : TRAILING_NOTES);
          text = t.text;
          markers.push({ kind, quote: t.quote });
        }
      } else {
        // قصة جديدة لم يحكها بآخر 4 أيام، أو جملة روتين عادية
        const recent = new Set(pastNotes.filter((n) => n.day >= day - 4).map((n) => n.text));
        const fresh = STORY_TEXTS.filter((x) => !recent.has(x));
        text = rand() < 0.45 && fresh.length ? pick(fresh) : pick(DIARY_TEXTS);
        // أحياناً يبدأ جملة ولا يكملها: نادر بالبداية، ويزيد مع التغيّر
        if (cutRand() < demoCutChance(drift)) {
          const t = TRAILING_NOTES[Math.floor(cutRand() * TRAILING_NOTES.length)];
          text = t.text;
          markers.push({ kind: "trailing", quote: t.quote });
        } else {
          pastNotes.push({ day, text });
        }
      }
      out.entries.push({ cycleId, dayIndex: day, text, source: "voice", kind: "note", done: false, createdAt });
      out.speechChecks.push({ cycleId, dayIndex: day, source: "voice", markers, entryIndex: out.entries.length - 1 });
    }
  }
  return out;
}

/**
 * يولّد ديمو "متسق القصة": يعيد التوليد حتى يقبله accept (مثلاً isCoherentDecline)،
 * بحد أقصى tries محاولة، ثم يعيد آخر محاولة. التوليد سريع ولا يمس قاعدة البيانات.
 */
/**
 * الديمو ثابت: نفس المريض ونفس الأرقام بكل كبسة، حتى لا يرى المحكّم مرة ديمو مبالغاً فيه.
 * البذرة مختارة لتغيّر معتدل وواضح (انظر الاختبار "fixed demo" في tests/demo.test.ts).
 */
export const DEMO_SEED = 1000;
/** بذرة جمل "يقطع الجملة بنصها" بالديمو الثابت */
export const DEMO_CUT_SEED = 32;

/** مولّد أرقام عشوائية ببذرة ثابتة (mulberry32) لنتائج قابلة للتكرار */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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

/** بذرة أرقام الصوت بالديمو الثابت: مستقلة، فلا تتغير بقية الديمو */
export const DEMO_VOICE_SEED = 7;

const VOICE_NOTES_STEADY = ["Steady pace, clear speech", "Even pace with few hesitations", "Fluent, short natural pauses"];
const VOICE_NOTES_SLOW = [
  "Slower pace with several silent pauses",
  "Hesitant start, long pause mid-sentence",
  "Slow, with filler sounds while searching for words",
];

/**
 * أرقام صوت ثابتة ومعقولة لكل جملة مسجّلة بالصوت بالديمو (لا يوجد صوت حقيقي بالديمو).
 * أول أسبوعين: نحو 140 كلمة/دقيقة ووقفات قليلة. آخر أسبوع: أبطأ تدريجياً، ووقفات وتردد أكثر.
 */
export function addDemoVoice(data: SimData, days: number, rand: () => number): SimData {
  const out: SimVoice[] = [];
  data.entries.forEach((e, i) => {
    if (e.source !== "voice") return;
    const drift = demoDrift(e.dayIndex, days);
    const words = (e.text.match(/[\p{L}\p{N}']+/gu) ?? []).length;
    const wpm = 140 * (1 - 0.16 * drift) + (rand() - 0.5) * 20;
    const speak = (words / wpm) * 60;
    const pauseRate = 3 + 3.5 * drift + (rand() - 0.5) * 1.2; // وقفات لكل دقيقة
    const nPauses = Math.max(0, Math.floor((pauseRate * speak) / 60 + rand()));
    const lens = Array.from({ length: nPauses }, () => 1 + rand() * 0.6 + drift * rand() * 1.2);
    const pauseSec = lens.reduce((a, b) => a + b, 0);
    const fillerRate = 2.5 + 3 * drift + (rand() - 0.5);
    const fillers = Math.max(0, Math.floor((fillerRate * speak) / 60 + rand()));
    const restarts = rand() < 0.04 + 0.18 * drift ? 1 : 0;
    const notes = drift > 0.4 ? VOICE_NOTES_SLOW : VOICE_NOTES_STEADY;
    out.push({
      cycleId: e.cycleId,
      dayIndex: e.dayIndex,
      entryIndex: i,
      seconds: Math.round((speak + pauseSec) * 10) / 10,
      words,
      pauses: nPauses,
      pauseSec: Math.round(pauseSec * 10) / 10,
      longestPauseSec: Math.round((lens.length ? Math.max(...lens) : 0) * 10) / 10,
      fillers,
      restarts,
      note: notes[Math.floor(rand() * notes.length)],
    });
  });
  return { ...data, voiceChecks: out };
}
