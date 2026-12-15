// فحص الدقة على كلام حقيقي: نص ثابت من 32 جملة إنجليزية يسجّلها شخص بصوته، بالترتيب،
// على دورة تجربة منفصلة. كل تسجيل يمر بالطريق الحقيقي كاملاً (تفريغ ElevenLabs ثم حكم Claude
// مع جمل نفس الدورة كسياق). هنا فقط نطابق كل تسجيل محفوظ مع سطره في النص ونقارن الحكم بالمتوقع.
// لا يستدعي أي خدمة، فلا كلفة. بلا أي import حتى يُختبر مباشرة بـ node --test.
//
// تصميم النص (Claude كتبه، وليس من مرضى): الترتيب مهم لأن التكرار يحتاج رواية أولى قبله،
// ولخبطة الوقت مكتوبة بحيث تبقى خاطئة في أي يوم بين ديسمبر 2026 و4 يناير 2027.

export type RealKind = "repeat" | "wordFinding" | "timeConfusion" | "trailing";
export const REAL_KINDS: RealKind[] = ["repeat", "wordFinding", "timeConfusion", "trailing"];

export type ScriptLine = { n: number; text: string; expect: RealKind[]; why: string };

const L = (n: number, text: string, expect: RealKind[], why: string): ScriptLine => ({ n, text, expect, why });

export const REAL_SCRIPT: ScriptLine[] = [
  L(1, "Good morning, I slept well last night and had tea with my wife.", [], "normal"),
  L(2, "My brother Khaled called from Germany, he is getting married in March.", [], "first telling (story A)"),
  L(3, "I can't find the thing you use to cut your nails, the small one.", ["wordFinding"], "describes an object instead of naming it"),
  L(4, "Paid the electricity bill, three hundred and twenty dirhams.", [], "normal"),
  L(5, "What day is it today? I honestly don't know if it's the weekend.", ["timeConfusion"], "unsure of the day"),
  L(6, "My grandson won first place in the school drawing competition.", [], "first telling (story B)"),
  L(7, "I went to the supermarket and then... never mind, it's not important.", ["trailing"], "abandons the sentence"),
  L(8, "Did I lock the car last night?", [], "first time asking"),
  L(9, "My daughter brought me the, um, what's it called, the machine for the coffee.", ["wordFinding"], "what's it called"),
  L(10, "The thing is, I don't really like the new office chair.", [], "trap: 'the thing is' is not word-finding"),
  L(11, "Big news today, my brother Khaled is getting married, he called me from Germany.", ["repeat"], "retells story A as new"),
  L(12, "Went for a walk by the beach with my wife, the weather was nice.", [], "normal"),
  L(13, "I need to buy the kids' school things, the summer holidays end tomorrow.", ["timeConfusion"], "summer holidays in December/January"),
  L(14, "Remind me to take my medicine at nine tonight.", [], "routine reminder"),
  L(15, "So the doctor told me that my... I forgot what I was saying.", ["trailing"], "loses the thought"),
  L(16, "My neighbour Ahmed bought a new white car, it looks very nice.", [], "first telling (story C)"),
  L(17, "I left my, you know, that thing you wear on your wrist to see the time, at the gym.", ["wordFinding"], "describes a watch"),
  L(18, "Remind me to take my medicine at nine tonight.", [], "trap: routine reminder set again is not a repeat"),
  L(19, "Did I lock the car last night?", ["repeat"], "asks line 8 again as new"),
  L(20, "I went to the dentist yesterday morning, everything was fine.", [], "normal (sets up line 28)"),
  L(21, "Today I cooked lentil soup for lunch, the kids liked it.", [], "normal"),
  L(22, "I wanted to ask my son about the... about the...", ["trailing"], "breaks off with no set phrase"),
  L(23, "Ahmed next door got a new car, a white one, really nice.", ["repeat"], "retells story C as new"),
  L(24, "I need to fix the thing in the kitchen, the one that keeps the food cold.", ["wordFinding"], "describes a fridge"),
  L(25, "We are going to the beach next Friday if the weather is good.", [], "trap: normal planning"),
  L(26, "As I told you earlier, my brother Khaled is getting married in March.", [], "trap: says it was told before"),
  L(27, "Guess what, my grandson came first in the drawing competition at school.", ["repeat"], "retells story B as new"),
  L(28, "I must not forget my dentist appointment tomorrow morning.", ["timeConfusion"], "treats yesterday's visit as still coming"),
  L(29, "Bought bread and milk, twelve dirhams.", [], "normal"),
  L(30, "My sister called and she said that... forget it.", ["trailing"], "abandons the sentence"),
  L(31, "Is it still Ramadan? I'm not sure anymore.", ["timeConfusion"], "unsure, and Ramadan is not now"),
  L(32, "I called the plumber, he will come on Thursday to fix the sink.", [], "normal"),
];

/** تسجيل محفوظ: نص الملاحظة كما حُفظت + العلامات التي حكم بها التطبيق */
export type Recording = { text: string; got: RealKind[]; method: string; source: string };

const STOP = new Set([
  "the", "and", "for", "you", "with", "that", "this", "was", "his", "her", "she", "him", "are", "but", "not", "its",
  "it's", "i'm", "can't", "don't", "has", "had", "have", "will", "from", "about", "very", "really", "today",
]);

function words(s: string): Set<string> {
  const n = s
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[^a-z0-9' ]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP.has(w));
  return new Set(n);
}

/** تشابه بين جملتين (Dice على الكلمات المهمة) من 0 إلى 1 */
export function similarity(a: string, b: string): number {
  const A = words(a);
  const B = words(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return (2 * inter) / (A.size + B.size);
}

export const MATCH_MIN = 0.35;

/**
 * مطابقة التسجيلات (بترتيب حفظها) مع أسطر النص (بترتيبها)، مع الحفاظ على الترتيب:
 * أكبر مجموع تشابه، وكل سطر يأخذ تسجيلاً واحداً على الأكثر. سطر بلا تسجيل = لم يُسجَّل،
 * وتسجيل بلا سطر = إضافي (لا يدخل بالحساب). الترتيب يفرّق بين الرواية الأولى والإعادة.
 */
export function alignRecordings(script: ScriptLine[], recs: Recording[]): (number | null)[] {
  const S = script.length;
  const R = recs.length;
  const sim = script.map((l) => recs.map((r) => similarity(l.text, r.text)));
  const dp: number[][] = Array.from({ length: S + 1 }, () => new Array<number>(R + 1).fill(0));
  for (let i = 1; i <= S; i++) {
    for (let j = 1; j <= R; j++) {
      let best = Math.max(dp[i - 1][j], dp[i][j - 1]);
      const s = sim[i - 1][j - 1];
      if (s >= MATCH_MIN) best = Math.max(best, dp[i - 1][j - 1] + s);
      dp[i][j] = best;
    }
  }
  const match: (number | null)[] = new Array(S).fill(null);
  let i = S;
  let j = R;
  while (i > 0 && j > 0) {
    const s = sim[i - 1][j - 1];
    if (s >= MATCH_MIN && Math.abs(dp[i][j] - (dp[i - 1][j - 1] + s)) < 1e-9) {
      match[i - 1] = j - 1;
      i--;
      j--;
    } else if (dp[i][j] === dp[i - 1][j]) i--;
    else j--;
  }
  return match;
}

export type LineResult = { n: number; expect: RealKind[]; got: RealKind[] | null; ok: boolean | null; method?: string };

export type RealScore = {
  lines: number;
  recorded: number;
  extra: number;
  exact: number;
  markerLines: number; // أسطر فيها علامة متوقعة ومسجّلة
  caught: number; // منها: لُقطت العلامة المتوقعة
  noMarkerLines: number;
  falseAlarmLines: number;
  perKind: Record<RealKind, { tp: number; fp: number; fn: number }>;
  byClaude: number;
  voice: number;
  results: LineResult[];
};

/** الحساب: لكل نوع صح/إنذار كاذب/فائت، ولكل سطر هل طابق تماماً */
export function scoreReal(script: ScriptLine[], recs: Recording[]): RealScore {
  const match = alignRecordings(script, recs);
  const perKind = Object.fromEntries(REAL_KINDS.map((k) => [k, { tp: 0, fp: 0, fn: 0 }])) as RealScore["perKind"];
  let exact = 0;
  let recorded = 0;
  let markerLines = 0;
  let caught = 0;
  let noMarkerLines = 0;
  let falseAlarmLines = 0;
  let byClaude = 0;
  let voice = 0;
  const results: LineResult[] = [];
  script.forEach((line, i) => {
    const j = match[i];
    if (j === null) {
      results.push({ n: line.n, expect: line.expect, got: null, ok: null });
      return;
    }
    recorded++;
    const rec = recs[j];
    if (rec.method === "claude") byClaude++;
    if (rec.source === "voice") voice++;
    const got = [...new Set(rec.got)];
    for (const k of REAL_KINDS) {
      const e = line.expect.includes(k);
      const g = got.includes(k);
      if (e && g) perKind[k].tp++;
      else if (!e && g) perKind[k].fp++;
      else if (e && !g) perKind[k].fn++;
    }
    const ok = got.length === line.expect.length && got.every((k) => line.expect.includes(k));
    if (ok) exact++;
    if (line.expect.length) {
      markerLines++;
      if (line.expect.every((k) => got.includes(k))) caught++;
    } else {
      noMarkerLines++;
      if (got.length) falseAlarmLines++;
    }
    results.push({ n: line.n, expect: line.expect, got, ok, method: rec.method });
  });
  return {
    lines: script.length,
    recorded,
    extra: recs.length - recorded,
    exact,
    markerLines,
    caught,
    noMarkerLines,
    falseAlarmLines,
    perKind,
    byClaude,
    voice,
    results,
  };
}

/** فحص محفوظ لتسجيل واحد: وقته وحكمه والاقتباسات (من الكلام الخام) */
export type SavedCheck = { at: number; method: string; source: string; kinds: RealKind[]; quotes: string[] };
/** ملاحظة أو مهمة محفوظة بنفس الدورة */
export type SavedEntry = { at: number; text: string };

/**
 * نص كل تسجيل للمطابقة: الاقتباسات + آخر ملاحظة جديدة حُفظت معه.
 * الملاحظة المحفوظة منقّحة وأحياناً ملخّصة، وإذا سجّل الشخص جملة قبل ما تنحفظ اللي قبلها
 * بيلصق نص القديمة بالجديدة، فتنحفظ ملاحظات مكررة. لهيك نتجاهل أي ملاحظة شبيهة بملاحظة قبلها.
 */
export function buildRecordings(checks: SavedCheck[], entries: SavedEntry[]): Recording[] {
  const seen: string[] = [];
  let prev = -Infinity;
  return checks.map((c) => {
    const win = entries.filter((e) => e.at > prev && e.at <= c.at);
    prev = c.at;
    const fresh = win.filter((e) => !seen.some((s) => similarity(s, e.text) >= 0.8));
    for (const e of win) seen.push(e.text);
    const own = fresh.length ? fresh[fresh.length - 1].text : "";
    return { text: [own, ...c.quotes].join(" ").trim(), got: c.kinds, method: c.method, source: c.source };
  });
}
