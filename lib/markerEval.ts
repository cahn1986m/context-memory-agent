// مجموعة اختبار اصطناعية (كتبها Claude، وليست من مرضى حقيقيين) لقياس كشف علامات الكلام.
// كل حالة: جملة جديدة + جمل سابقة للشخص نفسه + العلامات المتوقعة (فارغة = لا علامة).
// اليوم الثابت للاختبار: الثلاثاء 15 ديسمبر 2026، الساعة 10:00 صباحاً بتوقيت الإمارات.
// الأرقام الناتجة تقيس هذه الجمل فقط، ولا تعني دقة على كلام مرضى حقيقيين.

import type { MarkerKind, PriorSentence } from "./markers";

export const EVAL_NOW = new Date(Date.UTC(2026, 11, 15, 6, 0)); // 10:00 UAE, Tuesday

export type EvalCase = { id: string; lang: "ar" | "en"; sentence: string; prior: PriorSentence[]; expect: MarkerKind[] };

const p = (text: string, daysAgo = 0): PriorSentence => ({ text, daysAgo });

export const EVAL_CASES: EvalCase[] = [
  // ----- تكرار القصة أو السؤال -----
  { id: "r1", lang: "ar", sentence: "اليوم إجت بنتي سلمى وجابتلي كنافة من عند أبو سمير",
    prior: [p("بنتي سلمى إجت الصبح وجابتلي كنافة من أبو سمير، كتير انبسطت")], expect: ["repeat"] },
  { id: "r2", lang: "ar", sentence: "إمتى موعد الدكتور؟",
    prior: [p("إمتى موعد الدكتور؟"), p("ابني قلي الموعد الخميس الساعة 11")], expect: ["repeat"] },
  { id: "r3", lang: "ar", sentence: "جارنا أبو خالد اشترى سيارة جديدة لونها أبيض",
    prior: [p("أبو خالد جارنا جاب سيارة جديدة بيضا", 1)], expect: ["repeat"] },
  { id: "r4", lang: "en", sentence: "My grandson called me today, he got into the engineering college",
    prior: [p("Great news, my grandson got accepted into engineering, he called me this morning")], expect: ["repeat"] },
  { id: "r5", lang: "en", sentence: "Did I pay the electricity bill?",
    prior: [p("Did I pay the electricity bill?"), p("Paid electricity 230 AED", 1)], expect: ["repeat"] },
  { id: "r6", lang: "ar", sentence: "وش صار على معاملة البلدية؟",
    prior: [p("وش صار على معاملة البلدية؟", 1), p("ولدي قال المعاملة خلصت", 1)], expect: ["repeat"] },

  // ----- البحث عن الكلمة -----
  { id: "w1", lang: "ar", sentence: "ما لقيت هداك الشي اللي بفتح فيه الباب", prior: [], expect: ["wordFinding"] },
  { id: "w2", lang: "ar", sentence: "لازم اشتري الشغلة هي تبع الغسيل، شو اسمها", prior: [], expect: ["wordFinding"] },
  { id: "w3", lang: "ar", sentence: "حطيت الغرض هداك بالمطبخ ونسيت وين", prior: [], expect: ["wordFinding"] },
  { id: "w4", lang: "ar", sentence: "عايز اجيب الحاجة دي اللي بنشرب فيها الشاي", prior: [], expect: ["wordFinding"] },
  { id: "w5", lang: "en", sentence: "I need to buy the thing you use to open cans", prior: [], expect: ["wordFinding"] },
  { id: "w6", lang: "en", sentence: "Left my, what's it called, my glasses case at the clinic", prior: [], expect: ["wordFinding"] },

  // ----- لخبطة اليوم أو التاريخ -----
  { id: "t1", lang: "ar", sentence: "اليوم الجمعة ورح روح عالصلاة", prior: [], expect: ["timeConfusion"] },
  { id: "t2", lang: "ar", sentence: "شو اليوم؟ الأحد ولا الإثنين؟", prior: [], expect: ["timeConfusion"] },
  { id: "t3", lang: "ar", sentence: "بكرا أول يوم برمضان لازم جهّز الأكل", prior: [], expect: ["timeConfusion"] },
  { id: "t4", lang: "en", sentence: "What day is it today? I think it's Saturday", prior: [], expect: ["timeConfusion"] },
  { id: "t5", lang: "ar", sentence: "لازم روح لموعد الدكتور بكرا",
    prior: [p("رحت عالدكتور اليوم وقلي كل شي تمام", 1), p("موعد الدكتور كان مبارح الساعة 11", 1)], expect: ["timeConfusion"] },
  { id: "t6", lang: "en", sentence: "Good morning, time for dinner now", prior: [], expect: ["timeConfusion"] },

  // ----- جملة مقطوعة -----
  { id: "x1", lang: "ar", sentence: "رحت عند... شو كنت بدي قول", prior: [], expect: ["trailing"] },
  { id: "x2", lang: "ar", sentence: "كنت بدي احكي لابني عن... خلص مش مهم", prior: [], expect: ["trailing"] },
  { id: "x3", lang: "en", sentence: "I went to the bank and then... never mind", prior: [], expect: ["trailing"] },
  { id: "x4", lang: "en", sentence: "So the doctor said that the... I forgot what I was saying", prior: [], expect: ["trailing"] },

  // ----- علامتان بجملة واحدة -----
  { id: "m1", lang: "ar", sentence: "اليوم الخميس صح؟ لازم جيب هداك الشي من الصيدلية", prior: [], expect: ["timeConfusion", "wordFinding"] },
  { id: "m2", lang: "en", sentence: "I told my daughter about the, um, the thing... never mind", prior: [], expect: ["wordFinding", "trailing"] },

  // ----- بلا علامة (مصائد لإنذار كاذب) -----
  { id: "n1", lang: "ar", sentence: "اشتريت قهوة بخمسة دراهم", prior: [p("اشتريت قهوة بخمسة دراهم", 1), p("قهوة الصبح 5 دراهم", 2)], expect: [] },
  { id: "n2", lang: "ar", sentence: "ذكرني آخد دوا الضغط الساعة 9", prior: [p("ذكرني آخد دوا الضغط الساعة 9", 1)], expect: [] },
  { id: "n3", lang: "ar", sentence: "بكرا الأربعاء عندي موعد بالبنك الساعة 10", prior: [], expect: [] },
  { id: "n4", lang: "ar", sentence: "جبت المفتاح من عند الجيران وحطيته بالدرج", prior: [p("نسيت المفتاح عند الجيران")], expect: [] },
  { id: "n5", lang: "ar", sentence: "مثل ما قلتلك مبارح، سلمى نجحت بالامتحان", prior: [p("سلمى نجحت بالامتحان", 1)], expect: [] },
  { id: "n6", lang: "en", sentence: "Call the pharmacy tomorrow at 10", prior: [], expect: [] },
  { id: "n7", lang: "en", sentence: "Went for a walk in the park with my wife, it was nice", prior: [], expect: [] },
  { id: "n8", lang: "en", sentence: "Today is Tuesday, cleaning day", prior: [], expect: [] },
  { id: "n9", lang: "ar", sentence: "الغسالة خربت، اتصلت بالفني وقال بيجي الخميس", prior: [], expect: [] },
  { id: "n10", lang: "ar", sentence: "وش رايك نروح البحر الجمعة الجاية؟", prior: [], expect: [] },
  { id: "n11", lang: "en", sentence: "Paid the internet bill, 299 AED", prior: [p("Paid the internet bill, 299 AED", 30)], expect: [] },
  { id: "n12", lang: "ar", sentence: "لقيت النضارة، كانت بجيبة الجاكيت", prior: [p("وين حطيت النضارة؟")], expect: [] },
  { id: "n13", lang: "en", sentence: "The thing is, I don't like the new neighbour's dog", prior: [], expect: [] },
  { id: "n14", lang: "ar", sentence: "الحمد لله نمت منيح مبارح", prior: [], expect: [] },
];

export type EvalScore = {
  cases: number;
  exact: number; // الحالات التي طابقت فيها العلامات المتوقعة تماماً
  perKind: Record<MarkerKind, { tp: number; fp: number; fn: number }>;
  falseAlarmCases: number; // حالات بلا علامة متوقعة لكن ظهرت علامة
  noMarkerCases: number;
  misses: { id: string; expect: MarkerKind[]; got: MarkerKind[] }[];
};

/** يقارن النتائج بالمتوقع: لكل نوع، صح/إنذار كاذب/فائت */
export function scoreEval(results: { id: string; got: MarkerKind[] }[]): EvalScore {
  const kinds: MarkerKind[] = ["repeat", "wordFinding", "timeConfusion", "trailing"];
  const perKind = Object.fromEntries(kinds.map((k) => [k, { tp: 0, fp: 0, fn: 0 }])) as EvalScore["perKind"];
  let exact = 0;
  let falseAlarmCases = 0;
  let noMarkerCases = 0;
  const misses: EvalScore["misses"] = [];
  for (const c of EVAL_CASES) {
    const got = [...new Set(results.find((r) => r.id === c.id)?.got ?? [])];
    for (const k of kinds) {
      const e = c.expect.includes(k);
      const g = got.includes(k);
      if (e && g) perKind[k].tp++;
      else if (!e && g) perKind[k].fp++;
      else if (e && !g) perKind[k].fn++;
    }
    const same = got.length === c.expect.length && got.every((k) => c.expect.includes(k));
    if (same) exact++;
    else misses.push({ id: c.id, expect: c.expect, got });
    if (!c.expect.length) {
      noMarkerCases++;
      if (got.length) falseAlarmCases++;
    }
  }
  return { cases: EVAL_CASES.length, exact, perKind, falseAlarmCases, noMarkerCases, misses };
}
