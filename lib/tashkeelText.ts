// دوال صافية للتشكيل (بلا import حتى تُختبر مباشرة)

const HARAKAT = /[\u064B-\u0652\u0670\u0640]/g;

/** النص بلا حركات ولا مسافات زيادة، للمقارنة */
export function bareLetters(s: string): string {
  // الهمزة على الألف والتاء المربوطة ما بتغيّر الكلمة، فمنتجاهلها بالمقارنة
  return s
    .normalize("NFC")
    .replace(HARAKAT, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

/** التشكيل مقبول بس إذا نفس الحروف بالضبط (ما زاد ولا نقص ولا غيّر كلمة) */
export function sameText(original: string, voweled: string): boolean {
  return bareLetters(original) === bareLetters(voweled);
}

export function hasArabic(s: string): boolean {
  return /[\u0600-\u06FF]/.test(s);
}

