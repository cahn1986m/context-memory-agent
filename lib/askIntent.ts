// "اسأل يومك": يعرف إن كان السؤال عن المصاريف أو عن المهام، ولأي فترة، ويبني الجواب من السجلات نفسها.
// دوال صافية بلا أي import حتى تُختبر مباشرة.

const UAE_OFFSET_MS = 4 * 3600_000;
const DAY_MS = 24 * 3600_000;

export type AskKind = "money" | "tasks" | "open" | "search";
export type AskPeriod = "today" | "yesterday" | "week" | "month" | "all";

function norm(s: string): string {
  return s
    .normalize("NFKC")
    .replace(/[\u064B-\u0670\u065F]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase();
}

const MONEY = /(صرفت|صرفنا|صرف|مصروف|مصاريف|مصروفات|دفعت|دفعنا|فلوس|مصرياتي|حساباتي|كلفني|كلفتني|\bspen[dt]\b|\bspending\b|\bexpenses?\b|\bpaid\b|\bmoney\b|\bcost\b)/;
const INCOME = /(قبضت|دخلي|دخل|راتب|معاش|\bearned\b|\bincome\b|\breceived\b|\bsalary\b)/;
// "شو وعدت وما عملت؟": كل المهام المفتوحة، مش بس تبع اليوم
const OPEN = /(وعدت|وعدتهن|وعدته|قلت رح|قلت بدي|ما عملت|ما عملتها|ما خلصت|ما خلصتها|لسا ما|نسيت اعمل|\bpromis\w*|\bdidn'?t do\b|\bnot done\b|\bhaven'?t done\b|\bstill open\b|\bforgot to\b|\bsaid i'?d\b|\bsaid i would\b)/;
const TASKS = /(مهام|مهمه|مهماتي|باقي علي|باقي عليا|شو عندي|شو لازم|لازم اعمل|شو بقي|ما الذي علي|خلصت شو|\btasks?\b|\bto ?do\b|\bleft\b|\bpending\b)/;

/** نوع السؤال وفترته. بلا فترة مذكورة: اليوم */
export function detectAsk(question: string): { kind: AskKind; period: AskPeriod; income: boolean } {
  const q = norm(question);
  const income = INCOME.test(q);
  const kind: AskKind = OPEN.test(q) ? "open" : MONEY.test(q) || income ? "money" : TASKS.test(q) ? "tasks" : "search";
  const period: AskPeriod =
    /(امبارح|مبارح|البارحه|امس|\byesterday\b)/.test(q)
      ? "yesterday"
      : /(الاسبوع|هالاسبوع|هالجمعه|اسبوع|\bweek\b)/.test(q)
        ? "week"
        : /(الشهر|هالشهر|شهر|\bmonth\b)/.test(q)
          ? "month"
          : /(كل|من الاول|\ball\b|\btotal\b)/.test(q) && !/(اليوم|\btoday\b)/.test(q)
            ? "all"
            : "today";
  return { kind, period, income };
}

/** حدود الفترة بتوقيت الإمارات: من (شامل) إلى (غير شامل). "all" بلا بداية */
export function periodRange(period: AskPeriod, now: Date): { from: Date | null; to: Date } {
  const l = new Date(now.getTime() + UAE_OFFSET_MS);
  const start = Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate()) - UAE_OFFSET_MS;
  switch (period) {
    case "today":
      return { from: new Date(start), to: new Date(start + DAY_MS) };
    case "yesterday":
      return { from: new Date(start - DAY_MS), to: new Date(start) };
    case "week":
      return { from: new Date(start - 6 * DAY_MS), to: new Date(start + DAY_MS) };
    case "month":
      return { from: new Date(start - 29 * DAY_MS), to: new Date(start + DAY_MS) };
    default:
      return { from: null, to: new Date(start + DAY_MS) };
  }
}

function n(x: number): string {
  return Number.isInteger(x) ? String(x) : x.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

const PERIOD_AR: Record<AskPeriod, string> = {
  today: "اليوم",
  yesterday: "مبارح",
  week: "بآخر 7 أيام",
  month: "بآخر 30 يوم",
  all: "من أول ما بلّشت",
};
const PERIOD_EN: Record<AskPeriod, string> = {
  today: "today",
  yesterday: "yesterday",
  week: "in the last 7 days",
  month: "in the last 30 days",
  all: "since you started",
};

// أسماء أنواع المصاريف كما يراها المستخدم. التخزين يبقى بالإنكليزي (food...) والعرض حسب اللغة
const CAT_AR: Record<string, string> = {
  food: "أكل",
  transport: "مواصلات",
  bills: "فواتير",
  health: "صحة",
  shopping: "تسوّق",
  other: "غير ذلك",
};
const CAT_EN: Record<string, string> = {
  food: "food",
  transport: "transport",
  bills: "bills",
  health: "health",
  shopping: "shopping",
  other: "other",
};

/** اسم النوع بلغة المستخدم. النوع غير المعروف يظهر كما هو */
export function catName(category: string | null | undefined, lang: "ar" | "en"): string {
  if (!category) return "";
  return (lang === "ar" ? CAT_AR : CAT_EN)[category] ?? category;
}

export type AskTx = { amount: number; currency: string | null; note: string | null; category: string };

/** "25 درهم" أو "40 USD". العملة الفارغة تُحسب درهم */
export function money(amount: number, currency: string | null, lang: "ar" | "en"): string {
  const c = (currency || "AED").toUpperCase();
  if (c === "AED") return lang === "ar" ? `${n(amount)} درهم` : `AED ${n(amount)}`;
  return `${n(amount)} ${c}`;
}

/** مجموع كل عملة لحالها، الدرهم أولاً */
export function totalsByCurrency(txs: AskTx[]): { currency: string; amount: number }[] {
  const m = new Map<string, number>();
  for (const t of txs) {
    const c = (t.currency || "AED").toUpperCase();
    m.set(c, (m.get(c) ?? 0) + t.amount);
  }
  return [...m.entries()]
    .map(([currency, amount]) => ({ currency, amount }))
    .sort((a, b) => (a.currency === "AED" ? -1 : b.currency === "AED" ? 1 : b.amount - a.amount));
}

/** موضوع المصروف إن ذُكر: "على القهوة" ← { show: "القهوة", key: "قهوه" }، "on coffee" ← coffee */
export function topicOf(question: string): { show: string; key: string } | null {
  const s = question.normalize("NFKC").replace(/[\u064B-\u0670\u065F]/g, "");
  const ar = s.match(/(?:^|\s)(?:على\s+|علي\s+|عال|ع\s+)((?:ال)?[\u0621-\u064A]{2,})/);
  if (ar) {
    const show = ar[1];
    const key = norm(show).replace(/^ال/, "");
    if (key.length >= 2 && !/^(اليوم|يوم|الاسبوع|اسبوع|شهر|الشهر|كل)$/.test(norm(show))) return { show, key };
  }
  const en = s.toLowerCase().match(/\b(?:on|for)\s+(?:the\s+|my\s+)?([a-z]{3,})/);
  if (en && !["today", "yesterday", "week", "month", "this"].includes(en[1])) return { show: en[1], key: en[1] };
  return null;
}

/** هل المصروف عن هذا الموضوع (في ملاحظته أو تصنيفه) */
export function txMatches(t: AskTx, topic: string): boolean {
  const hay = norm(`${t.note ?? ""} ${t.category} ${CAT_AR[t.category] ?? ""}`).replace(/(^|\s)ال/g, "$1");
  return hay.includes(topic);
}

/** جواب سؤال المصاريف أو الدخل */
export function moneyAnswer(
  lang: "ar" | "en",
  period: AskPeriod,
  income: boolean,
  txs: AskTx[],
  topic: string | null = null, // للعرض فقط
): string {
  const p0 = lang === "ar" ? PERIOD_AR[period] : PERIOD_EN[period];
  const p = topic ? (lang === "ar" ? `على ${topic} ${p0}` : `on ${topic} ${p0}`) : p0;
  if (!txs.length) {
    if (lang === "ar") return income ? `ما سجّلت أي دخل ${p}.` : `ما سجّلت أي مصروف ${p}.`;
    return income ? `You recorded no income ${p}.` : `You recorded no spending ${p}.`;
  }
  const total = totalsByCurrency(txs)
    .map((t) => money(t.amount, t.currency, lang))
    .join(lang === "ar" ? " و" : " and ");
  const k = txs.length;
  if (lang === "ar") {
    const count = k === 1 ? "مرة وحدة" : k === 2 ? "مرتين" : `${k} مرات`;
    return income ? `قبضت ${p} ${total}، على ${count}.` : `صرفت ${p} ${total}، على ${count}.`;
  }
  return income
    ? `You received ${total} ${p}, in ${k} ${k === 1 ? "entry" : "entries"}.`
    : `You spent ${total} ${p}, in ${k} ${k === 1 ? "payment" : "payments"}.`;
}

/** سطر لكل مصروف: "25 درهم · قهوة" */
export function txLine(t: AskTx, lang: "ar" | "en"): string {
  const what = (t.note || "").trim() || (t.category !== "other" ? catName(t.category, lang) : "");
  return what ? `${money(t.amount, t.currency, lang)} · ${what}` : money(t.amount, t.currency, lang);
}

/** جواب سؤال المهام: كم باقي اليوم وكم خلص */
export function tasksAnswer(lang: "ar" | "en", open: number, doneToday: number): string {
  if (lang === "ar") {
    const left =
      open === 0 ? "ما باقي عليك ولا مهمة" : open === 1 ? "باقي عليك مهمة وحدة" : open === 2 ? "باقي عليك مهمتين" : `باقي عليك ${open} مهام`;
    const done = doneToday === 0 ? "" : doneToday === 1 ? "، وخلّصت وحدة اليوم" : `، وخلّصت ${doneToday} اليوم`;
    return `${left}${done}.`;
  }
  const left = open === 0 ? "Nothing left to do" : `${open} ${open === 1 ? "task" : "tasks"} left`;
  const done = doneToday ? `, and you finished ${doneToday} today` : "";
  return `${left}${done}.`;
}

/** جواب "شو وعدت وما عملت؟" من المهام المفتوحة */
export function openAnswer(lang: "ar" | "en", open: number): string {
  if (lang === "ar") {
    if (open === 0) return "كل شي قلت رح تعمله خلص.";
    if (open === 1) return "في شغلة وحدة قلت رح تعملها ولسا ما خلصت:";
    if (open === 2) return "في شغلتين قلت رح تعملهن ولسا ما خلصوا:";
    return `في ${open} ${open <= 10 ? "شغلات" : "شغلة"} قلت رح تعملهن ولسا ما خلصوا:`;
  }
  if (open === 0) return "Everything you said you'd do is done.";
  return open === 1 ? "1 thing you said you'd do is still open:" : `${open} things you said you'd do are still open:`;
}
