// الديمو: شهر قبل الدورة (حتى يبيّن "هالشهر مقابل الشهر الماضي")، وملاحظات نوم بالصوت،
// وقصص ضغط وكيف انحلّت. بذرة مستقلة، فما بتتغير أرقام تقرير المختص للدورة نفسها (الأيام قبل الدورة ما بتدخله).

import { randomUUID } from "crypto";
import { prisma } from "./db";
import { DAY_MS } from "./cycle";
import { seededRandom } from "./simulateData";

const SEED = 7311;
const UAE_MS = 4 * 3600_000;

const PREV_TASKS = [
  "Send the weekly update to the team",
  "Book the car service",
  "Pay the electricity bill",
  "Call the supplier about the delivery",
  "Buy a birthday gift for Sara",
  "Renew the gym membership",
  "Prepare slides for Monday's meeting",
  "Pick up the dry cleaning",
];
const PREV_NOTES = [
  "Nice walk on the corniche with the family",
  "Lunch with Fadi, good chat about his new kitchen",
  "Quiet day at work, finished early",
  "Watched a movie with the kids",
  "Busy at work this week, a lot of meetings",
];
const CATS: { category: string; note: string; min: number; max: number }[] = [
  { category: "food", note: "Groceries", min: 40, max: 120 },
  { category: "food", note: "Coffee", min: 12, max: 25 },
  { category: "transport", note: "Fuel", min: 60, max: 110 },
  { category: "shopping", note: "Clothes", min: 80, max: 200 },
  { category: "bills", note: "Phone bill", min: 120, max: 160 },
];

// قصص هالشهر (اليوم ضمن الدورة): ضغط، وكيف انحلّ، ودرس
const STORIES: { day: number; hour: number; text: string; mood: string }[] = [
  { day: 8, hour: 13, text: "Worried, the client payment is two weeks late and rent is due soon", mood: "stressed" },
  { day: 11, hour: 18, text: "Called the client again, they promised to pay on Sunday", mood: "neutral" },
  { day: 14, hour: 12, text: "Client finally paid and the rent is sorted, big relief. Next time I'll send invoices earlier", mood: "positive" },
  { day: 18, hour: 16, text: "Stressed at work, the deadline moved up and the manager wants the report early", mood: "stressed" },
  { day: 20, hour: 21, text: "Stayed late and finished the report, the manager was happy with it", mood: "positive" },
  { day: 24, hour: 15, text: "Money is tight again this week, I'm worried about the school fees", mood: "low" },
  { day: 26, hour: 19, text: "Cut down on eating out this week to save for the school fees", mood: "calm" },
];
const PREV_STORY = { day: -12, hour: 17, text: "A bit stressed at work, two projects at the same time", mood: "stressed" };

export async function seedDemoMonths(cycleId: string, startedAt: Date): Promise<number> {
  const rand = seededRandom(SEED);
  const between = (a: number, b: number) => a + rand() * (b - a);
  const dayStart = (day: number) =>
    Math.floor((startedAt.getTime() + UAE_MS) / DAY_MS) * DAY_MS - UAE_MS + (day - 1) * DAY_MS;
  const at = (day: number, hour: number) => new Date(dayStart(day) + hour * 3600_000);

  const entries: { id: string; cycleId: string; dayIndex: number; text: string; source: string; kind: string; done: boolean; createdAt: Date }[] = [];
  const speech: { cycleId: string; dayIndex: number; source: string; method: string; markers: object[]; mood: string; entryId: string; createdAt: Date }[] = [];
  const txs: { cycleId: string; dayIndex: number; kind: string; amount: number; category: string; note: string; createdAt: Date }[] = [];

  const add = (day: number, hour: number, text: string, kind: string, done: boolean, mood: string | null, markers: object[] = []) => {
    const id = randomUUID();
    entries.push({ id, cycleId, dayIndex: day, text, source: "voice", kind, done, createdAt: at(day, hour) });
    if (mood) speech.push({ cycleId, dayIndex: day, source: "voice", method: "demo", markers, mood, entryId: id, createdAt: at(day, hour) });
  };

  // الشهر الماضي: الأيام -29 لـ 0
  const openPrev = new Set<string>();
  for (let day = -29; day <= 0; day++) {
    if (rand() < 0.15) continue;
    const n = 2 + Math.floor(rand() * 3);
    for (let k = 0; k < n; k++) {
      const hour = 9 + k * 2 + rand();
      const r = rand();
      // علامة ذاكرة نادرة، وعلامات ضغط قليلة (2%)
      const marker = rand() < 0.03 ? [{ kind: "wordFinding", quote: "" }] : [];
      const mood = rand() < 0.5 ? "calm" : "positive";
      if (r < 0.55) {
        const text = PREV_TASKS[Math.floor(rand() * PREV_TASKS.length)];
        // كل مهمة ما خلصت بتنحط مرة وحدة بس، حتى ما تتكرر بخطة اليوم
        const done = rand() < 0.88 || openPrev.has(text);
        if (!done) openPrev.add(text);
        add(day, hour, text, "task", done, mood, marker);
      }
      else add(day, hour, PREV_NOTES[Math.floor(rand() * PREV_NOTES.length)], "note", false, mood, marker);
    }
    if (rand() < 0.6) {
      const c = CATS[Math.floor(rand() * CATS.length)];
      txs.push({ cycleId, dayIndex: day, kind: "expense", amount: Math.round(between(c.min, c.max)), category: c.category, note: c.note, createdAt: at(day, 14) });
    }
  }
  add(PREV_STORY.day, PREV_STORY.hour, PREV_STORY.text, "note", false, PREV_STORY.mood);
  add(-10, 20, "Finished both projects on time, felt good", "note", false, "positive");

  // النوم بالصوت: الشهر الماضي حوالي 23:00 → 7:00، وهالشهر النوم بيتأخر شوي شوي لحوالي 00:45 والصحيان متل ما هو.
  // ضمن الدورة بس بالأيام يلي فيها نشاط أصلاً، حتى ما تتغير "أيام النشاط" بتقرير المختص
  const activeRows = await prisma.entry.findMany({ where: { cycleId, dayIndex: { gte: 1 } }, select: { dayIndex: true }, distinct: ["dayIndex"] });
  const active = new Set(activeRows.map((r) => r.dayIndex));
  for (let day = -29; day <= 30; day++) {
    if (rand() < 0.3) continue; // مش كل ليلة في الملاحظتين
    if (day >= 1 && (!active.has(day) || (day < 30 && !active.has(day + 1)))) continue;
    const late = day <= 0 ? 0 : (day / 30) * 2.2;
    const bedHour = 23 + late + between(-0.4, 0.4);
    const wakeHour = 7 + between(-0.4, 0.3);
    add(day, bedHour, rand() < 0.5 ? "Going to sleep now" : "Off to bed, good night", "note", false, null);
    if (day < 30) add(day + 1, wakeHour, rand() < 0.5 ? "Just woke up, making coffee" : "Good morning, making my coffee", "note", false, null);
  }

  for (const s of STORIES) add(s.day, s.hour, s.text, "note", false, null);

  try {
    if (entries.length) await prisma.entry.createMany({ data: entries });
    if (txs.length) await prisma.transaction.createMany({ data: txs });
    if (speech.length) await prisma.speechCheck.createMany({ data: speech });
  } catch {
    return 0;
  }
  return entries.length;
}
