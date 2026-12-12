// أدوات معالجة النص العربي: تطبيع، استخراج كلمات مفتاحية، وقياس الاسترجاع

const STOP_RAW = [
  "في", "من", "على", "إلى", "عن", "مع", "هذا", "هذه", "ذلك", "التي", "الذي",
  "كان", "كانت", "أن", "إن", "ثم", "لم", "لن", "قد", "كل", "بعد", "قبل", "عند",
  "هو", "هي", "نحن", "أنا", "ماذا", "لكن", "حتى", "اليوم", "أمس", "وقد", "وكان",
];

export function normalizeAr(s: string): string {
  return s
    .normalize("NFKC")
    .replace(/[ً-ٰٟ]/g, "") // التشكيل
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase();
}

const STOP = new Set(STOP_RAW.map(normalizeAr));

/** كلمات ذات معنى (3 أحرف فأكثر، بدون حروف الربط الشائعة) */
export function tokenize(s: string): string[] {
  return normalizeAr(s)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3 && !STOP.has(w));
}

export function uniqueTokens(s: string): string[] {
  return [...new Set(tokenize(s))];
}

/** الكلمة الأطول في العبارة، وتُستخدم كموضوع للسؤال */
export function topicOf(text: string): string {
  const toks = uniqueTokens(text);
  if (!toks.length) return "";
  return toks.reduce((a, b) => (b.length > a.length ? b : a));
}

/** الكلمة الأصلية كما كتبها المستخدم (لعرضها بشكل صحيح) */
export function originalWord(text: string, normalized: string): string {
  const word = text.split(/[^\p{L}\p{N}]+/u).find((w) => normalizeAr(w) === normalized);
  return word ?? normalized;
}

/** نسبة كلمات العبارة المستهدفة التي وردت في الإجابة (0 إلى 1) */
export function scoreAnswer(answer: string, phrase: string): number {
  const targets = uniqueTokens(phrase);
  if (!targets.length) return 0;
  const given = new Set(tokenize(answer));
  const hits = targets.filter((t) => given.has(t)).length;
  return Number((hits / targets.length).toFixed(3));
}

/** جذع الكلمة: يحذف "ال" التعريف في البداية (المديرة ← مديرة) */
export function stemOf(word: string): string {
  const n = normalizeAr(word);
  return n.startsWith("ال") && n.length > 4 ? n.slice(2) : n;
}

/**
 * تلميح الحروف: أول حرفين من جذع أول كلمة ذات معنى، مع طول الكلمة وعدد الكلمات.
 * مثال: "المديرة" ← «مد…» (5 حروف)
 */
export function hintFor(phrase: string): string {
  const words = uniqueTokens(phrase);
  if (!words.length) return "";
  const stem = stemOf(originalWord(phrase, words[0]));
  return `«${stem.slice(0, 2)}…» (${stem.length} حروف)${words.length > 1 ? `، وعدد الكلمات ${words.length}` : ""}`;
}

/** تشابه جاكارد بين مجموعتين من الكلمات */
export function jaccard(a: string[], b: string[]): number {
  const A = new Set(a);
  const B = new Set(b);
  if (!A.size && !B.size) return 0;
  let inter = 0;
  A.forEach((x) => {
    if (B.has(x)) inter++;
  });
  return inter / (A.size + B.size - inter);
}
