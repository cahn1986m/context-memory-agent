import { extractContext } from "./context";
import { normalizeAr } from "./text";

// تصنيف الجملة اليومية (عربي وإنجليزي): حركة مالية، أو مهمة، أو ملاحظة. وقد تولّد الجملة الاثنين معاً.
// قواعد بسيطة وحتمية، بلا نموذج لغوي.

export type TxDraft = { kind: "expense" | "income"; amount: number; category: string; note: string };
export type EntryDraft = { kind: "task" | "note"; text: string };
export type Classification = { transaction: TxDraft | null; entry: EntryDraft | null };

// الكلمات المفتاحية (تُطبَّع قبل المقارنة). الإنجليزية تُقارَن كأجزاء كلمات
const EXPENSE_WORDS = ["صرفت", "دفعت", "اشتريت", "شريت", "مصروف", "فاتورة", "دفع", "كلفني", "عبيت", "عبينا", "عبأت", "شحنت", "حطيت بنزين", "filled up", "topped up", "recharged", "spent", "paid", "bought", "buy", "expense", "bill", "cost", "charged", "purchase"];
const INCOME_WORDS = ["قبضت", "استلمت", "استلم", "راتب", "بعت", "ربحت", "دخل", "حولولي", "received", "earned", "got paid", "salary", "income", "sold", "revenue", "deposit", "bonus"];
const TASK_WORDS = [
  "لازم", "مهمة", "أنجز", "انجز", "اتصل", "أرسل", "ارسل", "تذكير", "تذكرني", "موعد", "اجتماع", "أحضر", "احضر", "أراجع", "راجع",
  "need to", "must", "have to", "should", "call", "email", "send", "remind", "meeting", "deadline", "finish", "submit", "book", "review", "prepare", "schedule", "appointment", "task",
];

const CATEGORY_MAP: [string, string[]][] = [
  ["food", ["طعام", "أكل", "اكل", "مطعم", "غداء", "عشاء", "فطور", "قهوة", "كافيه", "بقالة", "food", "coffee", "lunch", "dinner", "breakfast", "restaurant", "grocer", "cafe", "snack"]],
  ["transport", ["مواصلات", "تاكسي", "أوبر", "اوبر", "بنزين", "وقود", "موقف", "مترو", "باص", "taxi", "uber", "fuel", "gas", "petrol", "bus", "metro", "parking", "transport"]],
  ["bills", ["فاتورة", "فواتير", "كهرباء", "انترنت", "إنترنت", "هاتف", "جوال", "رصيد", "تعبئة رصيد", "credit", "top up", "bill", "electric", "internet", "phone", "rent", "water bill"]],
  ["health", ["دواء", "صيدلية", "دكتور", "عيادة", "مستشفى", "علاج", "pharmacy", "medicine", "doctor", "clinic", "hospital", "health"]],
  ["shopping", ["ملابس", "تسوق", "حذاء", "هدية", "clothes", "shoes", "shopping", "gift", "store"]],
];

const NUMBER_WORDS: Record<string, number> = {
  واحد: 1, اثنين: 2, اثنان: 2, ثلاثة: 3, ثلاث: 3, أربعة: 4, اربعة: 4, خمسة: 5, خمس: 5,
  ستة: 6, ست: 6, سبعة: 7, سبع: 7, ثمانية: 8, ثماني: 8, تسعة: 9, تسع: 9, عشرة: 10, عشر: 10,
  مية: 100, مائة: 100, ميه: 100, ألف: 1000, الف: 1000,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100, thousand: 1000,
};

/** تحويل الأرقام العربية-الهندية إلى لاتينية */
function latinDigits(s: string): string {
  return s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/** يستخرج المبلغ الأول من الجملة (أرقام، أو كلمات بسيطة مثل "five" أو "خمسة") */
export function extractAmount(text: string): number | null {
  const t = latinDigits(text);
  const m = t.match(/(\d+(?:[.,]\d{1,2})?)/);
  if (m) {
    const n = Number(m[1].replace(",", "."));
    if (Number.isFinite(n) && n > 0) return n;
  }
  for (const w of normalizeAr(text).split(/\s+/)) {
    const clean = w.replace(/[^\p{L}]/gu, "");
    if (NUMBER_WORDS[clean] !== undefined) return NUMBER_WORDS[clean];
  }
  return null;
}

/** مطابقة: الكلمات العربية بالإلحاق (لأن الكلمة تتصل بأدوات)، والإنجليزية ككلمات كاملة */
function matches(text: string, word: string): boolean {
  const n = normalizeAr(text);
  const w = normalizeAr(word);
  if (/^[a-z ]+$/.test(w)) return new RegExp(`\\b${w}\\b`).test(n);
  return n.includes(w);
}

export function categorize(text: string): string {
  for (const [name, words] of CATEGORY_MAP) {
    if (words.some((w) => matches(text, w))) return name;
  }
  return "other";
}

const has = (text: string, words: string[]) => words.some((w) => matches(text, w));

export function classify(text: string): Classification {
  const clean = text.trim();
  const amount = extractAmount(clean);
  const isIncome = has(clean, INCOME_WORDS);
  const isExpense = has(clean, EXPENSE_WORDS);
  const isTask = has(clean, TASK_WORDS) || !!extractContext(clean).timing;

  let transaction: TxDraft | null = null;
  if (amount !== null && (isIncome || isExpense)) {
    transaction = {
      kind: isIncome && !isExpense ? "income" : "expense",
      amount,
      category: categorize(clean),
      note: clean,
    };
  }

  // بلا حركة مالية تُحفظ الجملة مهمةً أو ملاحظة. ومع حركة مالية تُحفظ مهمةً فقط إن ذُكرت مهمة
  let entry: EntryDraft | null = null;
  if (!transaction || isTask) {
    entry = { kind: isTask ? "task" : "note", text: clean };
  }
  return { transaction, entry };
}
