// الرد الفوري بعد كل ملاحظة، متل المساعد: شو انحفظ، ومتى رح يذكّره، وكم صرف اليوم.
// دوال صافية للاختبار، بلا أي import حتى تُختبر مباشرة بـ node --test.

export type ReplyInput = {
  lang: "ar" | "en";
  /** جواب سؤال المسا "شو خطتك لبكرا؟" */
  forTomorrow?: boolean;
  /** when: وقت التذكير كما يُقال ("بكرا الساعة 12:00 الظهر") من formatRemind، أو null */
  tasks: { text: string; when: string | null }[];
  notes: number;
  expenses: { amount: number; currency: string | null }[];
  incomes: { amount: number; currency: string | null }[];
  /** مجموع مصروف اليوم بالدرهم (بعد هذه الملاحظة) */
  todaySpendAed: number;
  /** سطور التذكير لحالها عن شخص أو مكان معروف انذكر ("آخر مرة مع أبو خالد: ...") */
  recall?: string[];
  /** مهام علّمناها إنها خلصت ("خلصت ...") */
  done?: string[];
  /** قال "خلصت" بس ما وضح شو: المهام يلي لسا مفتوحة (حتى 3)، أو [] إذا ما في. null: ما في شي غامض */
  openLeft?: string[] | null;
};

/** رقم للعرض: بلا كسور إن كان صحيحاً */
export function num(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

function money(amount: number, currency: string | null, lang: "ar" | "en"): string {
  const aed = !currency || currency === "AED";
  if (lang === "ar") return `${num(amount)} ${aed ? "درهم" : currency}`;
  return `${num(amount)} ${aed ? "AED" : currency}`;
}

function sumOf(xs: { amount: number; currency: string | null }[], lang: "ar" | "en"): string {
  const cur = xs[0]?.currency ?? null;
  const same = xs.every((x) => (x.currency ?? "AED") === (cur ?? "AED"));
  if (same) return money(xs.reduce((a, x) => a + x.amount, 0), cur, lang);
  return xs.map((x) => money(x.amount, x.currency, lang)).join(lang === "ar" ? " و" : " + ");
}

function countAr(n: number, one: string, two: string, many: string): string {
  return n === 1 ? one : n === 2 ? two : `${n} ${many}`;
}

/** جملة أو جملتين قصيرتين بلغة المستخدم */
export function buildReply(r: ReplyInput): string {
  const ar = r.lang === "ar";
  const parts: string[] = [];
  const done = (r.done ?? []).filter(Boolean);
  if (done.length === 1) parts.push(ar ? `علّمت "${done[0]}" إنها خلصت.` : `Marked "${done[0]}" as done.`);
  else if (done.length > 1) parts.push(ar ? `علّمت ${countAr(done.length, "مهمة", "مهمتين", "مهام")} إنهن خلصوا.` : `Marked ${done.length} tasks as done.`);
  if (r.openLeft) {
    if (r.openLeft.length) {
      const list = r.openLeft.join(ar ? "، " : ", ");
      parts.push(ar ? `ما عرفت أي مهمة خلصت. لسا مفتوح: ${list}.` : `I couldn't tell which task you finished. Still open: ${list}.`);
    } else if (!done.length) {
      parts.push(ar ? "ما في مهام مفتوحة عندك." : "You have no open tasks.");
    }
  }
  const handledDone = done.length > 0 || !!r.openLeft;
  const timed = r.tasks.filter((t) => t.when);
  const untimed = r.tasks.length - timed.length;

  if (r.forTomorrow && r.tasks.length) {
    parts.push(
      ar
        ? `تمام، خطة بكرا فيها ${countAr(r.tasks.length, "مهمة وحدة", "مهمتين", "مهام")}، وبتلاقيها بخطة الصبح.`
        : `Got it: ${r.tasks.length} task${r.tasks.length > 1 ? "s" : ""} for tomorrow. You'll see them in the morning plan.`,
    );
  } else if (untimed > 0) {
    parts.push(
      ar
        ? `سجّلت ${countAr(untimed, "مهمة", "مهمتين", "مهام")}.`
        : `Saved ${untimed} task${untimed > 1 ? "s" : ""}.`,
    );
  }
  // مهام بنفس الوقت: سطر واحد ("رح ذكّرك بمهمتين بكرا الساعة 10")
  const byWhen = new Map<string, number>();
  for (const t of timed) byWhen.set(t.when as string, (byWhen.get(t.when as string) ?? 0) + 1);
  for (const [when, n] of [...byWhen.entries()].slice(0, 2)) {
    if (n === 1) parts.push(ar ? `رح ذكّرك ${when}.` : `I'll remind you ${when}.`);
    else parts.push(ar ? `رح ذكّرك ${countAr(n, "بمهمة", "بمهمتين", "مهام")} ${when}.` : `I'll remind you of ${n} tasks ${when}.`);
  }
  if (r.expenses.length) {
    parts.push(ar ? `سجّلت مصروف ${sumOf(r.expenses, "ar")}.` : `Saved an expense of ${sumOf(r.expenses, "en")}.`);
  }
  if (r.incomes.length) {
    parts.push(ar ? `سجّلت دخل ${sumOf(r.incomes, "ar")}.` : `Saved income of ${sumOf(r.incomes, "en")}.`);
  }
  if (!r.tasks.length && !r.expenses.length && !r.incomes.length && r.notes && !handledDone) {
    parts.push(ar ? "سجّلت ملاحظتك." : "Saved your note.");
  }
  if (r.todaySpendAed > 0) {
    parts.push(ar ? `صرفت اليوم ${num(r.todaySpendAed)} درهم.` : `Spent today: ${num(r.todaySpendAed)} AED.`);
  }
  const base = parts.join(" ") || (ar ? "تم الحفظ." : "Saved.");
  const recall = (r.recall ?? []).filter(Boolean).slice(0, 2);
  return recall.length ? `${base}\n${recall.join("\n")}` : base;
}
