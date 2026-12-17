// وقت التذكير من كلام المستخدم: "ذكّرني الساعة 9"، "بكرا الساعة 3 العصر"، "at 9:30 pm"، "بعد نص ساعة".
// بتوقيت الإمارات (UTC+4، بلا توقيت صيفي). يرجع null إن لم يُذكر وقت واضح.
// هذا الملف بلا أي import حتى يمكن اختباره مباشرة بـ node --test.

const UAE_OFFSET_MS = 4 * 3600_000;
const MIN = 60_000;

const AR_DIGITS: Record<string, string> = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9" };

// أرقام الساعات بالكلام (عربي عامي وفصيح، عدد وترتيب، وإنجليزي). تُقارن بعد التطبيع: بلا "ال" والهمزة ألف والتاء المربوطة هاء
const HOUR_WORDS: [RegExp, number][] = [
  [/^(وحده|واحده|one)$/, 1],
  [/^(تنتين|ثنتين|اتنين|اثنين|ثنين|ثانيه|two)$/, 2],
  [/^(تلاته|ثلاثه|ثالثه|تالته|three)$/, 3],
  [/^(اربعه|رابعه|four)$/, 4],
  [/^(خمسه|خامسه|five)$/, 5],
  [/^(سته|سادسه|six)$/, 6],
  [/^(سبعه|سابعه|seven)$/, 7],
  [/^(تمانيه|ثمانيه|ثمان|تمنيه|ثامنه|تامنه|eight)$/, 8],
  [/^(تسعه|تاسعه|nine)$/, 9],
  [/^(عشره|عاشره|ten)$/, 10],
  [/^(حداش|احداش|حدعش|احدعش|eleven)$/, 11],
  [/^(طناش|اطناش|اتناش|اطنعش|اتنعش|twelve)$/, 12],
];
// "إحدى عشرة" و"الحادية عشرة"، "اثنا عشر" و"اثني عشر" و"الثانية عشرة"
const TWO_WORD_HOURS: [RegExp, number][] = [
  [/^(احدي|احدا|احد|حاديه|حادي)\s+عشر(ه)?$/, 11],
  [/^(اثنا|اثني|اتنا|اتني|اثنتا|اثنتي|ثنتا|ثنتي|ثانيه|ثاني)\s+عشر(ه)?$/, 12],
];

/** تطبيع كلمة عربية للمقارنة: الهمزات ألف، ى ياء، ة هاء، بلا تشكيل ولا "ال" في البداية */
function normWord(w: string): string {
  return w
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/^(وال|بال|ال)(?=\p{L}{2,})/u, "");
}

function hourWord(w: string): number | null {
  const n = normWord(w);
  for (const [re, h] of HOUR_WORDS) if (re.test(n)) return h;
  return null;
}

function twoWordHour(a: string, b: string): number | null {
  const n = `${normWord(a)} ${normWord(b)}`;
  for (const [re, h] of TWO_WORD_HOURS) if (re.test(n)) return h;
  return null;
}

const PM = /\b(pm|p\.m\.?|evening|afternoon|tonight|night)\b|مساء|مساءً|المسا|بالمسا|العصر|عصرا|عصراً|بالليل|الليل|الليلة|الليله|المغرب|بعد\s*(?:ال)?(?:ظهر|ضهر)/i;
const AM = /\b(am|a\.m\.?|morning)\b|صباحا|صباحاً|الصبح|الصباح|بالصبح|الفجر/i;
const NOON = /الظهر|ظهرا|ظهراً|الضهر|ضهرا|ضهراً|\bnoon\b/i;
const TODAY = /\btoday\b|\btonight\b|اليوم|الليلة|الليله|هلأ|هلق/i;
const TOMORROW = /\btomorrow\b|بكرا|بكرة|بكره|غدا|غداً|بكير بكرا/i;

/** وقت ذُكر بالساعة: {h, m} أو null */
function findClock(s: string): { h: number; m: number } | null {
  // 9:30 أو 9.30 بعد كلمة ساعة أو at، أو مع am/pm
  let m =
    s.match(/(?:الساعة|الساعه|ساعة|ساعه|عالساعة|عالساعه|\bat|@)\s*(\d{1,2})(?:[:.](\d{2}))?/i) ??
    s.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(?:am|pm|a\.m|p\.m|o'?clock)\b/i) ??
    s.match(/\b(\d{1,2})[:](\d{2})\b/) ??
    // "3 العصر" و"9 الصبح" و"5 بعد الظهر" بلا كلمة الساعة
    s.match(/(?<!\d)(\d{1,2})(?:[:.](\d{2}))?\s*(?=(?:بعد\s*)?(?:الصبح|بالصبح|الصباح|صباحا|صباحاً|الظهر|الضهر|ظهرا|ظهراً|العصر|عصرا|عصراً|المسا|بالمسا|مساء|مساءً|بالليل|الليل|المغرب|الفجر))/);
  if (m) {
    const h = Number(m[1]);
    const mm = m[2] ? Number(m[2]) : 0;
    if (h <= 24 && mm < 60) return addFraction(s, { h, m: mm }, !m[2]);
  }
  // الساعة تسعة / الساعة اثني عشر / الساعة الثانية عشرة / at nine
  m = s.match(/(?:الساعة|الساعه|ساعة|ساعه|عالساعة|عالساعه|\bat)\s+([\p{L}\u064B-\u0652]+)(?:\s+([\p{L}\u064B-\u0652]+))?/iu);
  if (m) {
    const h = (m[2] ? twoWordHour(m[1], m[2]) : null) ?? hourWord(m[1]);
    if (h !== null) return addFraction(s, { h, m: 0 }, true);
  }
  // "تلاتة العصر" و"تسعة الصبح" و"خمسة بعد الظهر" بلا كلمة الساعة
  const PARTS = "(?:بعد\\s*)?(?:الصبح|بالصبح|الصباح|صباحا|صباحاً|الظهر|الضهر|ظهرا|ظهراً|العصر|عصرا|عصراً|المسا|بالمسا|مساء|مساءً|بالليل|الليل|المغرب|الفجر)";
  m = s.match(new RegExp(`([\\p{L}\\u064B-\\u0652]+)(?:\\s+([\\p{L}\\u064B-\\u0652]+))?\\s+${PARTS}`, "u"));
  if (m) {
    const h = (m[2] ? twoWordHour(m[1], m[2]) ?? hourWord(m[2]) : null) ?? hourWord(m[1]);
    if (h !== null) return addFraction(s, { h, m: 0 }, true);
  }
  return null;
}

/** "ونص" و"وربع" و"إلا ربع" بعد الساعة */
function addFraction(s: string, t: { h: number; m: number }, may: boolean): { h: number; m: number } {
  if (!may) return t;
  if (/(الا|إلا|ألا)\s*(ربع)/.test(s)) return { h: (t.h + 23) % 24 || 0, m: 45 };
  if (/ونص|و نص|والنص|ونصف|\bthirty\b|\bhalf\b/.test(s)) return { ...t, m: 30 };
  if (/وربع|و ربع|\bquarter past\b/.test(s)) return { ...t, m: 15 };
  return t;
}

/** "بعد نص ساعة" و"بعد ساعتين" و"in 20 minutes" */
function findRelative(s: string): number | null {
  if (/بعد\s*(نص|نصف)\s*ساع/.test(s) || /\bin half an hour\b/i.test(s)) return 30;
  if (/بعد\s*ربع\s*ساع/.test(s)) return 15;
  if (/بعد\s*ساعتين/.test(s)) return 120;
  if (/بعد\s*(ساعة|ساعه)(?!\s*\d)/.test(s) || /\bin an hour\b/i.test(s)) return 60;
  let m = s.match(/بعد\s*(\d{1,3})\s*(دقيقة|دقيقه|دقايق|دقائق|د\b)/);
  if (m) return Number(m[1]);
  m = s.match(/بعد\s*(\d{1,2})\s*(ساعات|ساعة|ساعه)/);
  if (m) return Number(m[1]) * 60;
  m = s.match(/\bin\s+(\d{1,3})\s*(min|mins|minutes?)\b/i);
  if (m) return Number(m[1]);
  m = s.match(/\bin\s+(\d{1,2})\s*(h|hrs?|hours?)\b/i);
  if (m) return Number(m[1]) * 60;
  return null;
}

/** وقت التذكير (UTC) من نص بالعربي أو الإنجليزي، أو null */
/** defaultTomorrow: الجملة جواب "شو خطتك لبكرا؟"، فالوقت لبكرا إلا إن قال "اليوم" أو "الليلة" */
export function parseRemindAt(
  text: string | null | undefined,
  now: Date = new Date(),
  opts: { defaultTomorrow?: boolean } = {},
): Date | null {
  if (!text) return null;
  const s = text.replace(/[٠-٩]/g, (d) => AR_DIGITS[d] ?? d);

  const rel = findRelative(s);
  if (rel !== null && rel > 0 && rel <= 24 * 60) return new Date(now.getTime() + rel * MIN);

  const clock = findClock(s);
  if (!clock) return null;
  let { h } = clock;
  const { m } = clock;
  const tomorrow = TOMORROW.test(s) || (!!opts.defaultTomorrow && !TODAY.test(s));
  const pm = PM.test(s);
  const am = AM.test(s);
  const noon = NOON.test(s);

  // "الساعة 3 بالليل" = 3 الفجر، و"12 بالليل" = نص الليل
  const lateNight = /بالليل|(?<!\p{L})الليل(?!\p{L})|\bnight\b/iu.test(s) && (h <= 4 || h === 12);
  let night = false;
  if (h === 24) h = 0;
  if (lateNight) {
    if (h === 12) h = 0;
    night = true;
  } else if (pm && h < 12) h += 12;
  else if (am && h === 12) h = 0;
  else if (noon && h >= 1 && h <= 4) h += 12;

  // "الآن" بتوقيت الإمارات كأنه UTC، ثم نرجع للـ UTC الحقيقي
  const local = new Date(now.getTime() + UAE_OFFSET_MS);
  const at = (hour: number, plusDays: number) =>
    new Date(
      Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + plusDays, hour, m) - UAE_OFFSET_MS,
    );

  const explicit = night || pm || am || noon || h > 12 || h === 0;
  if (tomorrow) {
    // بكرا الساعة 3 بلا صبح/مسا: الأرجح بعد الظهر (قلّما يُضبط تذكير قبل 7 الصبح)
    return at(!explicit && h < 7 ? h + 12 : h, 1);
  }
  if (explicit) {
    const t = at(h, 0);
    return t.getTime() > now.getTime() ? t : at(h, 1);
  }
  // بلا صبح/مسا والساعة بين 1 و6: المقصود بعد الظهر (3 = 3 العصر)، فما حدا بيضبط تذكير الساعة 3 بالليل بلا ما يقول
  if (h >= 1 && h <= 6) {
    const t = at(h + 12, 0);
    return t.getTime() > now.getTime() ? t : at(h + 12, 1);
  }
  // بلا صبح/مسا: أقرب وقت قادم من الاثنين (9 الصبح أو 9 المسا)
  const options = [at(h % 12, 0), at((h % 12) + 12, 0), at(h % 12, 1)];
  return options.find((t) => t.getTime() > now.getTime()) ?? options[2];
}

/** كلمة وقت النهار حسب الساعة (0-23) بتوقيت الإمارات: الصبح، الظهر، بعد الظهر، بعد العصر، المسا، بالليل */
export function arDayPart(h: number): string {
  if (h >= 5 && h < 12) return "الصبح";
  if (h === 12) return "الظهر";
  if (h < 15 && h > 12) return "بعد الظهر";
  if (h >= 15 && h < 18) return "بعد العصر";
  if (h >= 18 && h < 22) return "المسا";
  return "بالليل";
}

/** وقت التذكير كما يُقال للمستخدم: "بكرا الساعة 12:00 الظهر" أو "tomorrow at 12:00 pm" (بتوقيت الإمارات) */
export function formatRemind(at: Date, now: Date, lang: "ar" | "en"): string {
  const l = new Date(at.getTime() + UAE_OFFSET_MS);
  const n = new Date(now.getTime() + UAE_OFFSET_MS);
  const dayOf = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const diff = Math.round((dayOf(l) - dayOf(n)) / 86_400_000);
  const h = l.getUTCHours();
  const mm = String(l.getUTCMinutes()).padStart(2, "0");
  const h12 = h % 12 || 12;
  const date = `${l.getUTCDate()}/${l.getUTCMonth() + 1}`;
  if (lang === "ar") {
    const day = diff === 0 ? "اليوم" : diff === 1 ? "بكرا" : `يوم ${date}`;
    const part = arDayPart(h);
    return `${day} الساعة ${h12}:${mm} ${part}`;
  }
  const day = diff === 0 ? "today" : diff === 1 ? "tomorrow" : `on ${date}`;
  return `${day} at ${h12}:${mm} ${h < 12 ? "am" : "pm"}`;
}

/**
 * وقت التذكير من ساعة 24 ("12:00") كما فهمها Claude من الكلام، مع "today"/"tomorrow" إن ذُكر اليوم.
 * يُستعمل إن لم يفهم parseRemindAt الجملة. بلا يوم: أقرب وقت قادم (أو بكرا إن كانت جواب خطة بكرا).
 */
export function remindFromClock(
  clock: string | null | undefined,
  day: string | null | undefined,
  now: Date = new Date(),
  opts: { defaultTomorrow?: boolean } = {},
): Date | null {
  const m = (clock ?? "").match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  if (h > 23 || mm > 59) return null;
  const local = new Date(now.getTime() + UAE_OFFSET_MS);
  const at = (plusDays: number) =>
    new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + plusDays, h, mm) - UAE_OFFSET_MS);
  if (day === "tomorrow" || (day !== "today" && opts.defaultTomorrow)) return at(1);
  const t = at(0);
  return t.getTime() > now.getTime() ? t : at(1);
}

/**
 * يوم بلا ساعة ("بكرا بدي ادفع الإيجار"): تذكير الساعة 10 الصبح بذاك اليوم (مع خطة الصبح)، أو null.
 * فقط بكرا وبعد بكرا، لأن "اليوم" بلا ساعة يظهر أصلاً بخطة اليوم.
 */
export function remindOnDay(text: string | null | undefined, now: Date = new Date(), hour = 10): Date | null {
  if (!text) return null;
  const plus = /بعد\s*(بكرا|بكرة|بكره|غدا)|\bday after tomorrow\b/i.test(text) ? 2 : TOMORROW.test(text) ? 1 : 0;
  if (!plus) return null;
  const local = new Date(now.getTime() + UAE_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + plus, hour, 0) - UAE_OFFSET_MS);
}
