// الملاحظة تنحفظ بكلام المستخدم: بلا ترجمة، بلا فصحى، بلا صيغة الغايب.
// إذا نص الذكاء طلع بلغة تانية أو بكلمات بعيدة عن كلام المستخدم، منرجع لكلامه هو.
// دوال صافية بلا أي import حتى تنختبر مباشرة.

const ARABIC = /[\u0600-\u06FF]/;
const HARAKAT = /[\u064B-\u0652\u0670\u0640]/g;
const PREFIXES = ["وال", "بال", "فال", "كال", "عال", "لل", "ال", "و", "ف", "ب", "ل", "ع"];

export function isArabic(s: string): boolean {
  return ARABIC.test(s);
}

/** نفس الكتابة: الاتنين عربي أو الاتنين مو عربي */
export function sameScript(a: string, b: string): boolean {
  return isArabic(a) === isArabic(b);
}

export function normWord(w: string): string {
  return w
    .toLowerCase()
    .replace(HARAKAT, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

function stem(w: string): string {
  for (const p of PREFIXES) {
    if (w.startsWith(p) && w.length - p.length >= 3) return w.slice(p.length);
  }
  return w;
}

export function wordsOf(s: string): string[] {
  return s
    .split(/[^\p{L}\p{N}\u064B-\u0652\u0670\u0640]+/u)
    .map(normWord)
    .filter((w) => w.length >= 2);
}

/** نسبة كلمات النص الموجودة بكلام المستخدم (بعد شيل حروف الجر الملزقة) */
export function overlap(item: string, original: string): number {
  const iw = wordsOf(item);
  if (!iw.length) return 0;
  const set = new Set<string>();
  for (const w of wordsOf(original)) {
    set.add(w);
    set.add(stem(w));
  }
  const hit = iw.filter((w) => set.has(w) || set.has(stem(w))).length;
  return hit / iw.length;
}

/** نص الذكاء إذا كان من كلام المستخدم نفسه، وإلا كلام المستخدم كما هو */
export function keepSpoken(item: string | null | undefined, original: string, min = 0.75): string {
  const o = original.trim();
  const t = (item ?? "").trim();
  if (!t) return o;
  if (!sameScript(t, o)) return o;
  if (overlap(t, o) < min) return o;
  return t;
}

// ===== "خلصت": تعليم المهام المنجزة =====

const DONE_WORDS = /(^|[^\p{L}])(خلصت|خلّصت|خلصنا|انتهيت|انجزت|أنجزت|عملتها|سويتها|خلصتها|done|finished|completed)(?=$|[^\p{L}])/iu;

/** هل الجملة بتحكي إنو خلّص شي؟ */
export function saysDone(text: string): boolean {
  return DONE_WORDS.test(text);
}

const GENERIC = new Set(
  [
    "خلصت", "خلّصت", "خلصنا", "انتهيت", "انجزت", "أنجزت", "عملت", "سويت", "خلصتها", "عملتها", "سويتها",
    "مهمه", "مهمتين", "مهام", "مهمات", "شغله", "شغلات", "شغلتين", "كل", "كلها", "كلهن", "اليوم", "هلق", "هلا",
    "من", "مع", "عن", "على", "في", "انا", "اني", "يلي", "اللي", "بس", "كمان", "تبع", "واحد", "وحده", "تنين", "اتنين",
    "done", "finished", "completed", "task", "tasks", "the", "my", "all", "today", "both", "two", "one", "with", "and", "i",
  ].map(normWord),
);

/** كلمات المحتوى بعبارة "خلصت ...": بلا أفعال الإنجاز ولا الكلمات العامة */
export function contentWords(s: string): string[] {
  return wordsOf(s).filter((w) => !GENERIC.has(w) && !GENERIC.has(stem(w)));
}

export type OpenTask = { id: string; text: string };

/**
 * يطابق عبارات "خلصت ..." مع المهام المفتوحة. بيعلّم بس المهمة الأوضح لكل عبارة.
 * unclear: في عبارة ما قدرنا نعرف مهمتها (متل "خلصت مهمتين")، فما منخمّن.
 */
export function matchDone(phrases: string[], open: OpenTask[]): { ids: string[]; unclear: boolean } {
  const ids: string[] = [];
  let unclear = false;
  for (const p of phrases) {
    const cw = contentWords(p);
    if (!cw.length) {
      unclear = true;
      continue;
    }
    const scored = open
      .filter((t) => !ids.includes(t.id))
      .map((t) => {
        const tw = new Set<string>();
        for (const w of wordsOf(t.text)) {
          tw.add(w);
          tw.add(stem(w));
        }
        const hit = cw.filter((w) => tw.has(w) || tw.has(stem(w))).length;
        return { id: t.id, score: hit / cw.length };
      })
      .sort((a, b) => b.score - a.score);
    const best = scored[0];
    const second = scored[1];
    if (best && best.score >= 0.5 && (!second || second.score < best.score)) ids.push(best.id);
    else unclear = true;
  }
  return { ids, unclear };
}
