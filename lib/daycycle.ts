// "دورة اليوم": خطة الصبح (10) وسؤال المسا (8). دوال صافية للاختبار، بلا أي import.
// نفس الدوال تبني نص الإشعار في الخادم، وبطاقة الخطة وزر "اسمعها" في التطبيق.

const UAE_OFFSET_MS = 4 * 3600_000;

export type PlanTask = { id: string; text: string; done: boolean; remindAt: Date | null; createdAt: Date };

function uaeDayKey(d: Date): number {
  const l = new Date(d.getTime() + UAE_OFFSET_MS);
  return Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate());
}

/**
 * مهام اليوم المفتوحة: ما له تذكير اليوم (بالترتيب حسب الوقت) ثم ما ليس له وقت (الأقدم أولاً).
 * المهمة المؤجلة لأيام قادمة لا تظهر.
 */
export function todayPlan<T extends PlanTask>(tasks: T[], now: Date): T[] {
  const today = uaeDayKey(now);
  const open = tasks.filter((t) => !t.done && (!t.remindAt || uaeDayKey(t.remindAt) <= today));
  const timed = open.filter((t) => t.remindAt).sort((a, b) => a.remindAt!.getTime() - b.remindAt!.getTime());
  const untimed = open.filter((t) => !t.remindAt).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  // نفس المهمة مكررة (نفس الكلام) بتطلع مرة وحدة بالخطة
  const seen = new Set<string>();
  return [...timed, ...untimed].filter((t) => {
    const k = t.text.trim().toLowerCase().replace(/[.!،,؟?]+$/u, "").replace(/\s+/g, " ");
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** حصيلة اليوم لسؤال المسا: المهام التي أُضيفت اليوم أو كان تذكيرها اليوم، وكم منها خلص */
export function dayTally(tasks: PlanTask[], now: Date): { total: number; done: number } {
  const today = uaeDayKey(now);
  const mine = tasks.filter(
    (t) => uaeDayKey(t.createdAt) === today || (t.remindAt && uaeDayKey(t.remindAt) === today),
  );
  return { total: mine.length, done: mine.filter((t) => t.done).length };
}

function countAr(k: number): string {
  return k === 1 ? "مهمة وحدة" : k === 2 ? "مهمتين" : `${k} مهام`;
}

function n(x: number): string {
  return Number.isInteger(x) ? String(x) : x.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

/** إشعار المسا الساعة 8 */
export function eveningMessage(
  lang: "ar" | "en",
  tally: { total: number; done: number },
  spentAed: number,
): { title: string; body: string } {
  if (lang === "ar") {
    const facts: string[] = [];
    if (tally.total) facts.push(`خلّصت ${tally.done} من ${tally.total} مهام`);
    if (spentAed > 0) facts.push(`صرفت ${n(spentAed)} درهم`);
    const head = facts.length ? `${facts.join(" و")} اليوم. ` : "";
    return {
      title: "سؤال المسا",
      body: `${head}شو خطتك لبكرا؟ قولها بصوتك وأنا برتّبها مهام وتذكيرات.`,
    };
  }
  const facts: string[] = [];
  if (tally.total) facts.push(`finished ${tally.done} of ${tally.total} tasks`);
  if (spentAed > 0) facts.push(`spent ${n(spentAed)} AED`);
  const head = facts.length ? `Today you ${facts.join(" and ")}. ` : "";
  return { title: "Evening check-in", body: `${head}What's your plan for tomorrow? Say it and I'll turn it into tasks and reminders.` };
}

/** إشعار الصبح الساعة 10. when: وقت أول مهمة كما يُقال ("اليوم الساعة 12:00 الظهر") أو null */
export function morningMessage(
  lang: "ar" | "en",
  plan: { text: string; when: string | null }[],
): { title: string; body: string } {
  const first = plan[0];
  const short = (s: string) => (s.length > 70 ? `${s.slice(0, 70)}…` : s);
  if (lang === "ar") {
    if (!first) return { title: "خطة اليوم", body: "صباح الخير. ما في مهام لليوم. شو ناوي تعمل اليوم؟ قولها بصوتك." };
    const count = countAr(plan.length);
    return {
      title: "خطة اليوم",
      body: `صباح الخير. عندك ${count} اليوم. أولها: ${short(first.text)}${first.when ? ` (${first.when})` : ""}. افتح لتسمع خطتك.`,
    };
  }
  if (!first) return { title: "Today's plan", body: "Good morning. No tasks for today. What do you plan to do? Say it out loud." };
  return {
    title: "Today's plan",
    body: `Good morning. You have ${plan.length} task${plan.length > 1 ? "s" : ""} today. First: ${short(first.text)}${first.when ? ` (${first.when})` : ""}. Open to hear your plan.`,
  };
}

/** نص زر "اسمعها": الخطة كاملة بجمل قصيرة */
export function planSpeech(lang: "ar" | "en", plan: { text: string; when: string | null }[], spentAed: number): string {
  const ar = lang === "ar";
  const parts: string[] = [ar ? "خطة اليوم." : "Your plan for today."];
  if (!plan.length) parts.push(ar ? "ما في مهام لليوم." : "No tasks for today.");
  else parts.push(ar ? `عندك ${countAr(plan.length)}.` : `You have ${plan.length} task${plan.length > 1 ? "s" : ""}.`);
  plan.forEach((p, i) => {
    const lead = ar ? (i === 0 ? "أولاً" : "بعدها") : i === 0 ? "First" : "Then";
    parts.push(`${lead}: ${p.text}${p.when ? (ar ? `، ${p.when}` : `, ${p.when}`) : ""}.`);
  });
  if (spentAed > 0) parts.push(ar ? `صرفت اليوم ${n(spentAed)} درهم.` : `You spent ${n(spentAed)} AED today.`);
  return parts.join(" ");
}
