import { normalizeAr } from "./text";

/**
 * محرك استخراج السياق (قواعد عربية وإنجليزية بـ Regex).
 * يستخرج من الملاحظة ثلاثة عناصر: المهمة/الحدث، الشخص/الجهة، التوقيت/الموعد.
 * لا يستدعي نموذجاً لغوياً، فالنتائج حتمية وسريعة.
 */

export type Slot = "person" | "timing" | "task";
export type Context = { task: string; person: string | null; timing: string | null };

const AR_TITLE =
  "(?:ال)?(?:أستاذ|استاذ|سيد|سيدة|دكتور|دكتورة|مهندس|مهندسة|مدير|مديرة|عميل|زميل|زميلة|فريق)";
const AR_WORD = "[\\p{L}]+";

// عربي: "مع زميلي" / "مع الأستاذ خالد" / "للعميل أحمد" / "إلى المدير"
const AR_PERSON = new RegExp(
  `(?:مع\\s+(?:${AR_TITLE}\\s+${AR_WORD}|${AR_WORD})|(?:إلى|الى)\\s+(?:${AR_TITLE}\\s+${AR_WORD}|${AR_WORD})|لل${AR_TITLE}\\s+${AR_WORD})`,
  "u",
);

// إنجليزي: "with my colleague" / "to Sara" / "for Mr. Khalid" (الأسماء تبدأ بحرف كبير)
const EN_PERSON =
  /\b(?:with|to|for)\s+(?:my |the |our )?(?:(?:Mr|Mrs|Ms|Dr)\.?\s+)?(?:manager|director|client|colleague|team|supplier|boss|accountant|customer|(?!(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b)[A-Z][a-z]+)(?:\s+[A-Z][a-z]+)?/;

const AR_TIME =
  "الساعة\\s*\\d{1,2}(?::\\d{2})?(?:\\s*(?:صباحاً|صباحا|مساءً|مساء))?|\\d{1,2}:\\d{2}|قبل\\s+(?:موعد\\s+)?الظهر|بعد\\s+(?:الظهر|العصر)|قبل\\s+المغرب|(?:الأسبوع|الاسبوع)\\s+(?:القادم|الجاي)|غداً|غدا|بكرة|الاثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|السبت|الأحد|الظهر|العصر|المساء|الصباح";

// إنجليزي: "at 10am", "2pm", "tomorrow", "next week", "on Thursday", "after lunch"
const EN_TIME =
  /\b(?:at\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?|\d{1,2}(?::\d{2})?\s*(?:am|pm)|today|tomorrow|tonight|this morning|this afternoon|this week|next week|(?:on\s+)?(?:next\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|before noon|after lunch)\b/i;

const TIME_RE = new RegExp(AR_TIME, "u");

export function extractContext(text: string): Context {
  const clean = text.replace(/\s+/g, " ").trim();

  const personM = clean.match(AR_PERSON) ?? clean.match(EN_PERSON);
  const timeM = clean.match(TIME_RE) ?? clean.match(EN_TIME);
  const person = personM ? personM[0].trim() : null;
  const timing = timeM ? timeM[0].trim() : null;

  let rest = clean;
  if (personM) rest = rest.replace(personM[0], " ");
  if (timeM) rest = rest.replace(timeM[0], " ");

  let words = rest.split(" ").filter((w) => w && w !== "و");
  // الفعل العربي الأول غالباً بصيغة المتكلم (راجعتُ، أرسلتُ): نحذفه لتبقى المهمة نفسها
  if (words.length > 1 && normalizeAr(words[0]).endsWith("ت")) words = words.slice(1);

  const task = words.slice(0, 6).join(" ") || clean.slice(0, 60);
  return { task, person, timing };
}

type Ctx = { task: string | null; person: string | null; timing: string | null };

export function slotPhrase(e: Ctx, slot: Slot): string {
  if (slot === "person") return e.person ?? "";
  if (slot === "timing") return e.timing ?? "";
  return e.task ?? "";
}
