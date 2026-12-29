// دفعة مخطط لها ("بكرا بدي ادفع الإيجار"، "لازم ادفع 300 كهربا"، "عليّ قسط") ليست مصروفاً اليوم:
// تصير مهمة بتذكير بيومها، والمبلغ يبقى بنص المهمة. تُحسب مصروفاً فقط حين يقول المستخدم إنه دفع.
// هذا الملف بلا أي import حتى يمكن اختباره مباشرة بـ node --test.

function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

// فعل ماضٍ: المال خرج فعلاً
const PAST =
  /(^|[^\p{L}])(دفعت|صرفت|اشتريت|شريت|سددت|سدّدت|حولت|دفعنا|صرفنا|اشترينا|كلفني|كلفتني|طلع علي|انخصم|عبيت|عبينا|عبيتها|عبيتلها|عبات|عبأت|شحنت|شحنتلي|حطيت|حطينا|تغديت|تعشيت|تغدينا|تعشينا|اكلت|اكلنا)(?!\p{L})|\b(paid|spent|bought|purchased|transferred|filled up|topped up|recharged)\b/u;

// نية أو واجب دفع: بدي/لازم/رح/عليّ + ادفع/اسدد/اشتري...
const INTENT =
  /(بدي|بدنا|لازم|رح|راح|ح|ه|بد|نويت|ناوي|مفروض|يجب|علي|عليي|باقي علي|ذكرني|ذكريني)\s*(ا|إ|ن)?(دفع|سدد|حول|اشتري|شتري|جدد|اصرف)|(ب|ح|ه)(دفع|سدد)\s+(بكرا|بكره|بكرة|غدا|بعد بكرا|الاسبوع|الشهر|اول الشهر|اخر الشهر)/u;
const INTENT_EN = /\b(need to|have to|has to|must|will|gonna|going to|should|remind me to|plan to)\s+(pay|buy|renew|transfer)\b|\b(due|owe|installment)\b/;

// دفعة مستحقة: "علي دفعه"، "عليّ قسط"، "قسط الشهر"، "مستحق"، "الإيجار بيستحق"
const DUE = /(علي|عليي|علينا)\s+(دفعه|قسط|فاتوره|ايجار|اجار)|مستحق|بيستحق|استحقاق|موعد الدفع|ما دفعت|لسا ما دفعت|لسه ما دفعت/u;

// يوم قادم + فعل دفع/شراء بأي صيغة غير الماضي: "بدفع الإيجار بكرا"، "pay rent tomorrow"
const FUTURE_DAY = /بكرا|بكره|بكرة|غدا|بعد بكرا|الاسبوع الجاي|الشهر الجاي|اول الشهر|اخر الشهر|\btomorrow\b|\bnext (week|month)\b/u;
// فعل دفع بالمضارع ("أدفع للمصلح 140"، "ندفع الإيجار"، "بدفعله") أو "لما يجي/بس يجي": لسا ما صار
const PRESENT_PAY = /(^|[^\p{L}])(ا|ن|ب|ح)(دفع|سدد|حول|شتري|اشتري)(?!ت)|(بس|لما|لمن|وقت)\s+(يجي|يوصل|يخلص|تجي|توصل)|\bwhen (he|she|it|they) (comes?|arrives?)\b/u;
const PAY_ANY = /(دفع|سدد|اشتري|شتري|جدد)|\b(pay|buy|renew)\b/u;

/** هل بالنص فعل ماضي يعني إن المصاري طلعت فعلاً ("عبيت بنزين"، "دفعت")؟ */
export function saysPaid(text: string | null | undefined): boolean {
  if (!text) return false;
  const s = norm(text);
  if (/ما\s+دفعت|لسا\s+ما|لسه\s+ما|didn'?t pay|not paid|unpaid/.test(s)) return false;
  return PAST.test(s);
}

/** هل النص دفعة قادمة أو مستحقة (وليست مصروفاً حصل)؟ */
export function isPlannedPayment(text: string | null | undefined): boolean {
  if (!text) return false;
  const s = norm(text);
  // "ما دفعت" تعني لم يدفع بعد، فهي ليست فعلاً ماضياً حصل
  const notPaid = /ما\s+دفعت|لسا\s+ما|لسه\s+ما|didn'?t pay|not paid|unpaid/.test(s);
  if (PAST.test(s) && !notPaid) return false;
  return INTENT.test(s) || INTENT_EN.test(s) || DUE.test(s) || notPaid || PRESENT_PAY.test(s) || (FUTURE_DAY.test(s) && PAY_ANY.test(s));
}

/** نص المهمة: نص البند، ويُضاف المبلغ إن لم يكن فيه */
export function plannedTaskText(text: string, amount: number, currency: string | null, lang: "ar" | "en"): string {
  const t = text.trim();
  if (/\d/.test(norm(t))) return t;
  const cur = currency && currency.toUpperCase() !== "AED" ? currency.toUpperCase() : lang === "ar" ? "درهم" : "AED";
  return lang === "ar" ? `${t} (${amount} ${cur})` : `${t} (${cur} ${amount})`;
}

/** بند مصروف من ملاحظة فيها أكتر من شي: لقدّام (مهمة) أو صار (مصروف)؟ كل بند بفعله */
export function itemPlanned(item: string, sentence: string | null | undefined): boolean {
  return isPlannedPayment(item) || (isPlannedPayment(sentence) && !saysPaid(item));
}
