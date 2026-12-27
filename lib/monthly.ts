// التقرير الشهري: أرقام هالشهر مقابل الشهر يلي قبله، وسطور لتقريرين:
// تقرير المستخدم (بيشوفه هو)، وتقرير المختص (أنماط بس، بلا ولا كلمة من كلام المستخدم ولا أسماء).
// دوال صافية بلا import (إلا الأنواع من sleep.ts) حتى تنختبر مباشرة.

import { sleepEventOf, nightsFrom, summarizeSleep, clockFromBedMin, type SleepSummary } from "./sleep.ts";

const DAY = 24 * 3600_000;
export const MONTH_DAYS = 30;

export type MEntry = { text: string; kind: string; done: boolean; createdAt: Date };
export type MTx = { kind: string; amount: number; currency: string | null; category: string; createdAt: Date };
export type MSpeech = { mood: string | null; markers: number; createdAt: Date };
export type MLife = { kind: string; name: string; wish: boolean; createdAt: Date };

export type Topic = "money" | "work" | "family" | "health";
const TOPICS: Topic[] = ["money", "work", "family", "health"];

const TOPIC_WORDS: Record<Topic, RegExp> = {
  money: /(مصاري|مصاريف|فلوس|دفعه|دفعة|قسط|ديون|دين|ايجار|إيجار|فاتوره|فاتورة|راتب|معاش|money|rent|bill|payment|salary|debt|loan|budget)/iu,
  work: /(شغل|الشغل|دوام|مدير|المدير|اجتماع|زبون|الزبون|مشروع|عقد|مصنع|work|boss|manager|meeting|client|deadline|project|office)/iu,
  family: /(مرتي|زوجتي|زوجي|ولادي|الولاد|ابني|بنتي|اهلي|أهلي|العيله|العيلة|امي|أمي|ابوي|wife|husband|kids|son|daughter|family|mom|dad)/iu,
  health: /(تعبان|تعبانه|مريض|وجع|راسي|ضهري|دكتور|مستشفى|tired|sick|pain|headache|doctor|hospital)/iu,
};
const STRESS_WORDS =
  /(ضغط|مضغوط|قلقان|قلق|متضايق|زعلان|معصب|مو بحال|مش بحال|تعبان|خايف|متأخر|متاخر|ما في مصاري|stress|stressed|worried|anxious|upset|pressure|late|behind|exhausted|overwhelmed)/iu;

export type MonthStats = {
  activeDays: number;
  notes: number;
  tasksCreated: number;
  tasksDone: number;
  doneRate: number | null;
  spendAed: number;
  topCategories: { category: string; amount: number }[];
  measured: number;
  moodSignShare: number | null;
  stress: Record<Topic, number>;
  stressNotes: number;
  sleep: SleepSummary;
  sentences: number;
  markerRate: number | null;
  added: { people: string[]; places: string[]; wishes: string[] };
};

export type MonthlyInput = { entries: MEntry[]; transactions: MTx[]; speech: MSpeech[]; life: MLife[] };

function inRange(d: Date, from: number, to: number): boolean {
  const t = d.getTime();
  return t > from && t <= to;
}

export function topicsOf(text: string): Topic[] {
  return TOPICS.filter((t) => TOPIC_WORDS[t].test(text));
}

export function isStressNote(text: string): boolean {
  return STRESS_WORDS.test(text);
}

export function statsFor(input: MonthlyInput, from: number, to: number): MonthStats {
  const entries = input.entries.filter((e) => inRange(e.createdAt, from, to));
  const tx = input.transactions.filter((x) => inRange(x.createdAt, from, to));
  const speech = input.speech.filter((s) => inRange(s.createdAt, from, to));
  const life = input.life.filter((l) => inRange(l.createdAt, from, to));

  const days = new Set(entries.map((e) => Math.floor((e.createdAt.getTime() + 4 * 3600_000) / DAY)));
  const tasks = entries.filter((e) => e.kind === "task");
  const done = tasks.filter((t) => t.done).length;

  const exp = tx.filter((x) => x.kind === "expense" && (!x.currency || x.currency === "AED"));
  const byCat = new Map<string, number>();
  for (const x of exp) byCat.set(x.category, (byCat.get(x.category) ?? 0) + x.amount);
  const topCategories = [...byCat.entries()]
    .map(([category, amount]) => ({ category, amount: Math.round(amount) }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3);

  const measured = speech.filter((s) => s.mood);
  const signs = measured.filter((s) => s.mood === "stressed" || s.mood === "low").length;

  const stress: Record<Topic, number> = { money: 0, work: 0, family: 0, health: 0 };
  let stressNotes = 0;
  for (const e of entries) {
    if (!isStressNote(e.text)) continue;
    stressNotes++;
    for (const t of topicsOf(e.text)) stress[t]++;
  }

  const events = entries
    .map((e) => ({ type: sleepEventOf(e.text), at: e.createdAt }))
    .filter((x): x is { type: "bed" | "wake"; at: Date } => x.type !== null);

  const markers = speech.reduce((a, s) => a + s.markers, 0);

  return {
    activeDays: Math.min(days.size, MONTH_DAYS),
    notes: entries.filter((e) => e.kind === "note").length,
    tasksCreated: tasks.length,
    tasksDone: done,
    doneRate: tasks.length >= 5 ? Math.round((done / tasks.length) * 100) : null,
    spendAed: Math.round(exp.reduce((a, x) => a + x.amount, 0)),
    topCategories,
    measured: measured.length,
    moodSignShare: measured.length >= 10 ? Math.round((signs / measured.length) * 100) : null,
    stress,
    stressNotes,
    sleep: summarizeSleep(nightsFrom(events)),
    sentences: speech.length,
    markerRate: speech.length >= 20 ? Math.round((markers / speech.length) * 1000) / 10 : null,
    added: {
      people: life.filter((l) => l.kind === "person").map((l) => l.name),
      places: life.filter((l) => l.kind !== "person" && !l.wish).map((l) => l.name),
      wishes: life.filter((l) => l.wish).map((l) => l.name),
    },
  };
}

export type Monthly = { current: MonthStats; previous: MonthStats; from: Date; to: Date };

export function computeMonthly(input: MonthlyInput, now = new Date()): Monthly {
  const to = now.getTime();
  const mid = to - MONTH_DAYS * DAY;
  const from = mid - MONTH_DAYS * DAY;
  return { current: statsFor(input, mid, to), previous: statsFor(input, from, mid), from: new Date(mid), to: now };
}

type Lang = "ar" | "en";
type Dir = "up" | "down" | "same" | "na";

/** مقارنة بعتبة: الفرق النسبي لازم يكون 15% أو أكتر حتى نقول أعلى أو أقل */
export function compare(cur: number | null, prev: number | null, minAbs = 0): Dir {
  if (cur === null || prev === null) return "na";
  const diff = cur - prev;
  if (Math.abs(diff) <= minAbs) return "same";
  const base = Math.max(Math.abs(prev), 1);
  if (Math.abs(diff) / base < 0.15) return "same";
  return diff > 0 ? "up" : "down";
}

const CAT_AR: Record<string, string> = { food: "أكل", transport: "مواصلات", bills: "فواتير", health: "صحة", shopping: "تسوّق", other: "غير ذلك" };
const TOPIC_AR: Record<Topic, string> = { money: "مادي", work: "شغل", family: "عيلة", health: "صحة" };
const TOPIC_EN: Record<Topic, string> = { money: "money", work: "work", family: "family", health: "health" };

function dirWord(d: Dir, lang: Lang, up: [string, string], down: [string, string], same: [string, string]): string {
  const i = lang === "ar" ? 0 : 1;
  return d === "up" ? up[i] : d === "down" ? down[i] : same[i];
}

function topTopics(s: MonthStats): Topic[] {
  return TOPICS.filter((t) => s.stress[t] > 0)
    .sort((a, b) => s.stress[b] - s.stress[a])
    .slice(0, 2);
}

function hoursText(h: number, lang: Lang): string {
  return lang === "ar" ? `${h} ساعات` : `${h} hours`;
}

/** سطور الأنماط: نفس الأرقام للتقريرين. withNames=false للمختص (بلا أسماء ولا كلمات) */
export function patternLines(m: Monthly, lang: Lang): string[] {
  const { current: c, previous: p } = m;
  const ar = lang === "ar";
  const lines: string[] = [];
  // كل سطر عليه مصدره: "من ملاحظاتك" (أرقام مسجّلة) أو "استنتاج" (قراءة الذكاء لكلامك)
  const add = (src: "notes" | "inferred", text: string) => {
    const tag = src === "notes" ? (ar ? "من ملاحظاتك" : "From your notes") : ar ? "استنتاج" : "Inferred";
    lines.push(`${tag} · ${text}`);
  };

  // الإنجاز
  if (c.tasksCreated) {
    const d = compare(c.doneRate, p.doneRate, 5);
    const base = ar
      ? `المهام: خلصت ${c.tasksDone} من ${c.tasksCreated}${c.doneRate !== null ? ` (${c.doneRate}%)` : ""}`
      : `Tasks: ${c.tasksDone} of ${c.tasksCreated} done${c.doneRate !== null ? ` (${c.doneRate}%)` : ""}`;
    const cmp =
      d === "na"
        ? ""
        : dirWord(d, lang, ["، أكتر من الشهر الماضي", ", more than last month"], ["، أقل من الشهر الماضي", ", fewer than last month"], ["، متل الشهر الماضي", ", about the same as last month"]);
    add("notes", `${base}${cmp}${d !== "na" && p.doneRate !== null ? (ar ? ` (${p.doneRate}%)` : ` (${p.doneRate}%)`) : ""}.`);
  }

  // المزاج والضغط
  {
    const d = compare(c.moodSignShare, p.moodSignShare, 2);
    if (c.moodSignShare === null) add("inferred", ar ? "المزاج والضغط: ما في كلام كفاية لنقيسه." : "Mood and stress: not enough speech to measure.");
    else
      add("inferred", 
        dirWord(
          d,
          lang,
          ["علامات الضغط بالكلام: أعلى من الشهر الماضي.", "Stress signs in speech: higher than last month."],
          ["علامات الضغط بالكلام: أقل من الشهر الماضي.", "Stress signs in speech: lower than last month."],
          ["علامات الضغط بالكلام: متل الشهر الماضي تقريباً.", "Stress signs in speech: about the same as last month."],
        ),
      );
  }

  // نوع الضغط (عنوان بس)
  const tops = topTopics(c);
  if (tops.length) {
    const names = tops.map((t) => (ar ? TOPIC_AR[t] : TOPIC_EN[t])).join(ar ? " و" : " and ");
    add("inferred", ar ? `نوع الضغط الأكتر هالشهر: ${names}.` : `Main stress type this month: ${names}.`);
  }

  // النوم من الصوت
  if (!c.sleep.enough) {
    add("notes", 
      ar
        ? `النوم: ما في بيانات كفاية (${c.sleep.nights} ليالي فيها "فايت نام" و"فقت").`
        : `Sleep: not enough data (${c.sleep.nights} nights with both a bedtime and a wake-up note).`,
    );
  } else {
    const hrs = c.sleep.avgHours as number;
    const bed = clockFromBedMin(c.sleep.avgBedMin as number);
    let cmp = "";
    if (p.sleep.enough) {
      const dh = Math.round((hrs - (p.sleep.avgHours as number)) * 10) / 10;
      const db = (c.sleep.avgBedMin as number) - (p.sleep.avgBedMin as number);
      if (Math.abs(dh) >= 0.5) cmp += ar ? `، ${dh < 0 ? "أقل" : "أكتر"} بـ${Math.abs(dh)} ساعة من الشهر الماضي` : `, ${Math.abs(dh)} h ${dh < 0 ? "less" : "more"} than last month`;
      if (Math.abs(db) >= 30) cmp += ar ? `، والنوم ${db > 0 ? "أتأخر" : "أبكر"} بحوالي ${Math.round(Math.abs(db) / 15) * 15} دقيقة` : `, bedtime about ${Math.round(Math.abs(db) / 15) * 15} min ${db > 0 ? "later" : "earlier"}`;
    }
    add("notes", 
      ar
        ? `النوم (من ${c.sleep.nights} ليلة): معدّل ${hoursText(hrs, lang)}، وبتنام حوالي ${bed}${cmp}.`
        : `Sleep (from ${c.sleep.nights} nights): about ${hoursText(hrs, lang)}, bedtime around ${bed}${cmp}.`,
    );
  }

  // المصاريف
  if (c.spendAed > 0) {
    const d = compare(c.spendAed, p.spendAed > 0 ? p.spendAed : null);
    const cats = c.topCategories.map((x) => (ar ? CAT_AR[x.category] ?? x.category : x.category)).join(ar ? "، " : ", ");
    const level =
      d === "na"
        ? ar ? "انسجلت هالشهر" : "recorded this month"
        : dirWord(d, lang, ["أعلى من الشهر الماضي", "higher than last month"], ["أقل من الشهر الماضي", "lower than last month"], ["متل الشهر الماضي تقريباً", "about the same as last month"]);
    add("notes", ar ? `المصاريف: ${level}، وأكترها على ${cats}.` : `Spending: ${level}, mostly on ${cats}.`);
  }

  // نمط الكلام والذاكرة (بلا تشخيص)
  {
    const d = compare(c.markerRate, p.markerRate, 1);
    if (c.markerRate === null) add("inferred", ar ? "نمط الكلام والذاكرة: ما في جمل كفاية لنقارن." : "Speech and memory pattern: not enough sentences to compare.");
    else
      add("inferred", 
        dirWord(
          d,
          lang,
          ["نمط الكلام والذاكرة: إشارات أكتر من الشهر الماضي.", "Speech and memory pattern: more signs than last month."],
          ["نمط الكلام والذاكرة: إشارات أقل من الشهر الماضي.", "Speech and memory pattern: fewer signs than last month."],
          ["نمط الكلام والذاكرة: ثابت تقريباً.", "Speech and memory pattern: about stable."],
        ),
      );
  }

  // النشاط
  add("notes", 
    ar
      ? `الأيام يلي سجّلت فيها: ${c.activeDays} من 30${p.activeDays ? ` (الشهر الماضي ${p.activeDays})` : ""}.`
      : `Days with notes: ${c.activeDays} of 30${p.activeDays ? ` (last month ${p.activeDays})` : ""}.`,
  );
  return lines;
}

/** تقرير المختص: أنماط بس. ممنوع فيه أي كلمة من كلام المستخدم أو أي اسم */
export function specialistLines(m: Monthly, lang: Lang): string[] {
  return [...patternLines(m, lang), lang === "ar" ? "هذا مو تشخيص." : "This is not a diagnosis."];
}

/** بصمة ثابتة لسطور التقرير: حتى ما ينبعت غير يلي شافه المستخدم بالظبط */
export function reportHash(lines: string[]): string {
  let h = 5381;
  for (const ch of lines.join("\n")) h = ((h << 5) + h + ch.charCodeAt(0)) >>> 0;
  return h.toString(36);
}
