// ذاكرة المستخدم التانية: الناس والأماكن والخدمات يلي ذكرها بملاحظاته، وكل وحدة إلها ملف صغير.
// دوال صافية بلا أي import حتى تُختبر مباشرة بـ node --test.

export type LifeKind = "person" | "place" | "service";
export type Sentiment = "good" | "bad" | "mixed" | "neutral";

export type LifeMentionLite = {
  what: string;
  saidBy: string | null;
  sentiment: string;
  createdAt: Date;
  entryId?: string | null;
};
export type LifeItemLite = {
  id: string;
  kind: string;
  name: string;
  key: string;
  role: string | null;
  sentiment: string;
  wish: boolean;
  lastAt: Date;
  mentions: LifeMentionLite[];
};

const DAY_MS = 24 * 3600_000;

/** تطبيع للمطابقة: بلا تشكيل، ألف واحدة، حروف صغيرة، بلا علامات ترقيم */
export function normText(s: string): string {
  return s
    .normalize("NFKC")
    .replace(/[\u064B-\u0670\u065F]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .replace(/[.,!?;:"'()\-–—،؛؟«»“”]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// كلمات قبل الاسم ما بتغيّر الشخص ("الدكتورة لينا" = "لينا"، "Mr. Khalid" = "Khalid")
const TITLES = new Set(["mr", "mrs", "ms", "dr", "the", "استاذ", "الاستاذ", "دكتور", "الدكتور", "دكتوره", "الدكتوره", "حج", "الحج", "السيد", "سيد", "المعلم", "معلم"]);

/** مفتاح الاسم: مطبّع وبلا ألقاب، حتى "Abu Khaled" و"abu khaled" و"أبو خالد" ما يصيروا ملفين */
export function nameKey(name: string): string {
  const words = normText(name).split(" ").filter(Boolean);
  const kept = words.filter((w, i) => !(TITLES.has(w) && i < words.length - 1));
  return kept.join(" ").slice(0, 80);
}

function hasWord(hay: string, needle: string): boolean {
  if (!needle) return false;
  // الحروف العربية بتلزق فيها أدوات ("بأبو خالد"، "لسامر")، فمنقبل حرف واحد قبل الاسم
  const esc = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[\\s])[وبلفك]?${esc}($|[\\s])`, "u").test(hay);
}

/** الملفات المعروفة يلي انذكر اسمها بالجملة (مطابقة بالكود، بلا ذكاء اصطناعي) */
export function findMentioned<T extends { name: string; key: string }>(text: string, items: T[]): T[] {
  const hay = normText(text);
  const out: T[] = [];
  for (const it of items) {
    const k = it.key || nameKey(it.name);
    // اسم من حرفين ما منطابقه، كتير بيعلق غلط
    if (k.length < 3) continue;
    if (hasWord(hay, k)) out.push(it);
  }
  // الاسم الأطول أولاً ("أبو خالد" قبل "خالد")، وما منرجّع اسم داخل اسم تاني
  out.sort((a, b) => (b.key || b.name).length - (a.key || a.name).length);
  return out.filter((x, i) => !out.slice(0, i).some((y) => (y.key || nameKey(y.name)).includes(x.key || nameKey(x.name))));
}

/** الرأي بالملف من تجاربه: آخر تجربة واضحة بتغلب، ولو في منيح ومزعج قريبين = مختلط */
export function sentimentOf(mentions: { sentiment: string; createdAt: Date }[]): Sentiment {
  const clear = mentions
    .filter((m) => m.sentiment === "good" || m.sentiment === "bad" || m.sentiment === "mixed")
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  if (!clear.length) return "neutral";
  const last = clear[0].sentiment as Sentiment;
  const goods = clear.filter((m) => m.sentiment === "good").length;
  const bads = clear.filter((m) => m.sentiment === "bad").length;
  if (last === "mixed") return "mixed";
  if (goods && bads && Math.abs(goods - bads) <= 1 && clear.length >= 3) return "mixed";
  return last;
}

/** "قبل 3 أسابيع" / "3 weeks ago" */
export function agoText(then: Date, now: Date, lang: "ar" | "en"): string {
  const days = Math.max(0, Math.floor((now.getTime() - then.getTime()) / DAY_MS));
  if (lang === "ar") {
    if (days === 0) return "اليوم";
    if (days === 1) return "مبارح";
    if (days < 7) return days === 2 ? "قبل يومين" : `قبل ${days} أيام`;
    if (days < 56) {
      const w = Math.round(days / 7);
      return w === 1 ? "قبل أسبوع" : w === 2 ? "قبل أسبوعين" : `قبل ${w} أسابيع`;
    }
    const m = Math.round(days / 30);
    return m === 1 ? "قبل شهر" : m === 2 ? "قبل شهرين" : `قبل ${m} أشهر`;
  }
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 56) {
    const w = Math.round(days / 7);
    return w === 1 ? "a week ago" : `${w} weeks ago`;
  }
  const m = Math.round(days / 30);
  return m === 1 ? "a month ago" : `${m} months ago`;
}

function trimEnd(s: string): string {
  return s.trim().replace(/[.。!؟?،,]+$/u, "");
}

/** سطر "مين قال": "قال سامر" / "Samer said" */
export function saidByText(saidBy: string | null, lang: "ar" | "en"): string {
  if (!saidBy) return "";
  return lang === "ar" ? `، حسب ${saidBy}` : ` (${saidBy} said)`;
}

/**
 * سطر التذكير لحاله بالرد الفوري لما ينذكر شخص أو مكان معروف:
 * "آخر مرة مع أبو خالد: خلّص الحمام متأخر 3 أسابيع (قبل شهر)."
 * بياخد أهم تجربة سابقة (واضحة منيحة أو مزعجة)، وإلا آخر وحدة. ما بيحسب يلي انحفظ هلّق.
 */
export function recallLine(
  item: { name: string; wish: boolean; mentions: LifeMentionLite[] },
  lang: "ar" | "en",
  now: Date,
  skipEntryIds: string[] = [],
): string | null {
  const past = item.mentions
    .filter((m) => !(m.entryId && skipEntryIds.includes(m.entryId)))
    .filter((m) => now.getTime() - m.createdAt.getTime() > 60_000)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  if (!past.length) return null;
  // تجربته هو أولاً (المزعجة قبل المنيحة)، بعدين يلي حكاه غيره
  const bad = (m: LifeMentionLite) => m.sentiment === "bad" || m.sentiment === "mixed";
  const pick =
    past.find((m) => bad(m) && !m.saidBy) ??
    past.find((m) => bad(m)) ??
    past.find((m) => m.sentiment === "good" && !m.saidBy) ??
    past.find((m) => m.sentiment === "good") ??
    past[0];
  const ago = agoText(pick.createdAt, now, lang);
  const raw = trimEnd(pick.what);
  const what = lang === "en" ? raw.charAt(0).toLowerCase() + raw.slice(1) : raw;
  if (lang === "ar") {
    const head = pick.saidBy ? `عن ${item.name}، ${pick.saidBy} قال` : `آخر مرة مع ${item.name}`;
    return `${head}: ${what} (${ago}).`;
  }
  const head = pick.saidBy ? `About ${item.name}, ${pick.saidBy} said` : `Last time with ${item.name}`;
  return `${head}: ${what} (${ago}).`;
}

// ===== "اسأل يومك" من الملفات: جواب بالقواعد إذا ما في Claude =====

const ROLE_WORDS: [RegExp, RegExp][] = [
  // [كلمات السؤال، كلمات الدور/الملف]
  [/(مقاول|معلم|دهان|صيانه|تصليح|بيت|\bcontractor|\bpaint|\brenovat|\bbuilder|\bfix\b)/, /(مقاول|دهان|معلم|صيانه|بناء|contractor|paint|builder|renovat|handyman|plumb|electric)/],
  [/(اكل|اتغدى|اتعشى|مطعم|جوعان|عشا|غدا|\beat\b|\bfood|\brestaurant|\blunch|\bdinner|\bhungry)/, /(مطعم|اكل|مشاوي|مندي|شاورما|restaurant|food|grill|mandi|shawarma|diner)/],
  [/(قهوه|كافيه|كوفي|\bcoffee|\bcafe)/, /(قهوه|كافيه|كوفي|coffee|cafe)/],
  [/(دكتور|طبيب|عياده|اسنان|\bdoctor|\bdentist|\bclinic)/, /(دكتور|طبيب|عياده|اسنان|doctor|dentist|clinic)/],
  [/(سياره|كراج|ميكانيك|زيت|\bcar\b|\bgarage|\bmechanic|\boil change)/, /(كراج|ميكانيك|سياره|garage|mechanic|car|oil)/],
  [/(طلعه|رحله|نطلع|سفره|ويكند|\btrip|\bweekend|\bouting|\bgo out)/, /(رحله|سد|بحر|حديقه|trip|dam|beach|park|outing)/],
];

/** هل السؤال بيدور على حدا أو محل من حياة المستخدم ("بدي مقاول"، "شو آكل؟") */
export function lifeTopics(question: string): RegExp[] {
  const q = normText(question);
  return ROLE_WORDS.filter(([ask]) => ask.test(q)).map(([, role]) => role);
}

/** ترتيب الملفات المناسبة: يلي بدو يجرّبه أولاً بالأكل والطلعات، ثم المنيح، والمزعج بالآخر (تحذير) */
export function pickForQuestion(question: string, items: LifeItemLite[]): LifeItemLite[] {
  const topics = lifeTopics(question);
  const q = normText(question);
  const byName = findMentioned(question, items);
  if (byName.length) return byName.slice(0, 3);
  if (!topics.length) {
    // كلمات السؤال نفسها بالدور أو بالتجارب
    const words = q.split(" ").filter((w) => w.length >= 4);
    if (!words.length) return [];
    return items
      .filter((it) => {
        const hay = normText(`${it.role ?? ""} ${it.mentions.map((m) => m.what).join(" ")}`);
        return words.some((w) => hay.includes(w));
      })
      .slice(0, 3);
  }
  const rank = (it: LifeItemLite) => (it.wish ? 0 : it.sentiment === "good" ? 1 : it.sentiment === "neutral" ? 2 : it.sentiment === "mixed" ? 3 : 4);
  // الدور أولاً ("مقاول")، وإذا ما في، الكلمات بالتجارب
  const byRole = items.filter((it) => topics.some((r) => r.test(normText(`${it.role ?? ""} ${it.name}`))));
  const pool = byRole.length
    ? byRole
    : items.filter((it) => topics.some((r) => r.test(normText(it.mentions.map((m) => m.what).join(" ")))));
  return pool.sort((a, b) => rank(a) - rank(b) || b.lastAt.getTime() - a.lastAt.getTime()).slice(0, 4);
}

/** سطر الملف بالجواب: "أبو خالد (مقاول): خلّص متأخر 3 أسابيع، حسب سامر" */
export function itemLine(it: LifeItemLite, lang: "ar" | "en"): string {
  const m = [...it.mentions].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const best = m.find((x) => x.sentiment !== "neutral" && !x.saidBy) ?? m.find((x) => x.sentiment !== "neutral") ?? m[0];
  const role = it.role ? ` (${it.role})` : "";
  const wish = it.wish ? (lang === "ar" ? " · بدك تجرّبه" : " · you want to try it") : "";
  const what = best ? `: ${trimEnd(best.what)}${saidByText(best.saidBy, lang)}` : "";
  return `${it.name}${role}${what}${wish}`;
}

/** جواب قصير بالقواعد من الملفات */
export function localLifeAnswer(question: string, items: LifeItemLite[], lang: "ar" | "en"): { answer: string; picked: LifeItemLite[] } | null {
  const picked = pickForQuestion(question, items);
  if (!picked.length) return null;
  const good = picked.find((x) => x.wish || x.sentiment === "good");
  const bad = picked.find((x) => x.sentiment === "bad");
  const parts: string[] = [];
  if (lang === "ar") {
    if (good) parts.push(good.wish ? `كنت حابب تجرّب ${good.name}.` : `${good.name} كان منيح معك.`);
    if (bad && bad !== good) parts.push(`وانتبه من ${bad.name}، تجربتك معه كانت مزعجة.`);
    if (!parts.length) parts.push("هاد يلي بتذكره من ملاحظاتك:");
  } else {
    if (good) parts.push(good.wish ? `You wanted to try ${good.name}.` : `${good.name} was good for you.`);
    if (bad && bad !== good) parts.push(`Be careful with ${bad.name}, that one went badly.`);
    if (!parts.length) parts.push("Here's what your notes say:");
  }
  return { answer: parts.join(" "), picked };
}

// كلمات العيلة: ما منعطيها "منيح" أو "مزعج". كلمة كاملة بس (حتى "ابني" ما تطابق "ابنية")
const FAMILY = new Set(
  [
    "مرتي", "زوجتي", "زوجي", "جوزي", "مراتي", "الزوجه", "الزوج", "امي", "ابي", "بابا", "ماما", "اخي", "اختي", "خيي", "ابني", "بنتي",
    "ولادي", "عيلتي", "حماتي", "حماي", "والدي", "والدتي", "ابن", "بنت", "اخ", "اخت",
    "wife", "husband", "mother", "father", "mom", "dad", "son", "daughter", "brother", "sister", "kids", "kid", "children",
  ].map((w) => normText(w)),
);
export function isFamily(text: string): boolean {
  return normText(text).split(" ").some((w) => FAMILY.has(w) || FAMILY.has(w.replace(/^ال/, "")));
}

/** تصنيف ثابت للعرض */
export function kindLabel(kind: string, lang: "ar" | "en"): string {
  const ar: Record<string, string> = { person: "شخص", place: "مكان", service: "خدمة" };
  const en: Record<string, string> = { person: "Person", place: "Place", service: "Service" };
  return (lang === "ar" ? ar : en)[kind] ?? kind;
}

export function sentimentLabel(s: string, lang: "ar" | "en"): string {
  const ar: Record<string, string> = { good: "منيح", bad: "مزعج", mixed: "بين وبين", neutral: "" };
  const en: Record<string, string> = { good: "Good", bad: "Bad experience", mixed: "Mixed", neutral: "" };
  return (lang === "ar" ? ar : en)[s] ?? "";
}

/** شبكة أمان: كلمات مصرية أو خليجية شائعة → شامية (كلمة كاملة فقط) */
const LEVANTINE_SWAPS: Array<[string, string]> = [
  ["حاجات", "شغلات"],
  ["الحاجات", "الشغلات"],
  ["كويس", "منيح"],
  ["كويسة", "منيحة"],
  ["دلوقتي", "هلق"],
  ["كده", "هيك"],
  ["دهم", "درهم"],
  ["الكلاينت", "الزبون"],
  ["كلاينت", "زبون"],
  ["الكلاينتس", "الزباين"],
  ["الديدلاين", "الموعد"],
  ["ديدلاين", "موعد"],
  ["الميتنغ", "الاجتماع"],
  ["ميتنغ", "اجتماع"],
  ["الميتينغ", "الاجتماع"],
  ["الريبورت", "التقرير"],
  ["البروجكت", "المشروع"],
  ["البروجيكت", "المشروع"],
];

export function levantineFix(text: string): string {
  let out = text;
  for (const [from, to] of LEVANTINE_SWAPS) {
    out = out.replace(new RegExp(`(?<![\\p{L}\\p{M}])([وفبل]?)${from}(?![\\p{L}\\p{M}])`, "gu"), `$1${to}`);
  }
  return out;
}
