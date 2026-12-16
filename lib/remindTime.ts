// وقت التذكير من كلام المستخدم: "ذكّرني الساعة 9"، "بكرا الساعة 3 العصر"، "at 9:30 pm"، "بعد نص ساعة".
// بتوقيت الإمارات (UTC+4، بلا توقيت صيفي). يرجع null إن لم يُذكر وقت واضح.
// هذا الملف بلا أي import حتى يمكن اختباره مباشرة بـ node --test.

const UAE_OFFSET_MS = 4 * 3600_000;
const MIN = 60_000;

const AR_DIGITS: Record<string, string> = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9" };

// أرقام الساعات بالكلام (عربي عامي وفصيح، وإنجليزي)
const HOUR_WORDS: [RegExp, number][] = [
  [/^(وحدة|واحدة|واحده|وحده|one)$/, 1],
  [/^(تنتين|ثنتين|اتنين|اثنين|ثنين|two)$/, 2],
  [/^(تلاتة|ثلاثة|تلاته|ثلاثه|three)$/, 3],
  [/^(اربعة|أربعة|اربعه|أربعه|four)$/, 4],
  [/^(خمسة|خمسه|five)$/, 5],
  [/^(ستة|سته|six)$/, 6],
  [/^(سبعة|سبعه|seven)$/, 7],
  [/^(تمانية|ثمانية|تمانيه|ثمانيه|ثمان|eight)$/, 8],
  [/^(تسعة|تسعه|nine)$/, 9],
  [/^(عشرة|عشره|ten)$/, 10],
  [/^(حداش|احداش|إحداش|حدعش|احدعش|eleven)$/, 11],
  [/^(طناش|اطناش|اتناش|اطنعش|اتنعش|twelve)$/, 12],
];

function hourWord(w: string): number | null {
  for (const [re, n] of HOUR_WORDS) if (re.test(w)) return n;
  return null;
}

const PM = /\b(pm|p\.m\.?|evening|afternoon|tonight|night)\b|مساء|مساءً|المسا|بالمسا|العصر|عصرا|عصراً|بالليل|الليل|الليلة|الليله|المغرب/i;
const AM = /\b(am|a\.m\.?|morning)\b|صباحا|صباحاً|الصبح|الصباح|بالصبح|الفجر/i;
const NOON = /الظهر|ظهرا|ظهراً|\bnoon\b/i;
const TOMORROW = /\btomorrow\b|بكرا|بكرة|بكره|غدا|غداً|بكير بكرا/i;

/** وقت ذُكر بالساعة: {h, m} أو null */
function findClock(s: string): { h: number; m: number } | null {
  // 9:30 أو 9.30 بعد كلمة ساعة أو at، أو مع am/pm
  let m =
    s.match(/(?:الساعة|الساعه|ساعة|ساعه|عالساعة|عالساعه|\bat|@)\s*(\d{1,2})(?:[:.](\d{2}))?/i) ??
    s.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(?:am|pm|a\.m|p\.m|o'?clock)\b/i) ??
    s.match(/\b(\d{1,2})[:](\d{2})\b/);
  if (m) {
    const h = Number(m[1]);
    const mm = m[2] ? Number(m[2]) : 0;
    if (h <= 24 && mm < 60) return addFraction(s, { h, m: mm }, !m[2]);
  }
  // الساعة تسعة / at nine
  m = s.match(/(?:الساعة|الساعه|ساعة|ساعه|عالساعة|عالساعه|\bat)\s+([\p{L}]+)/iu);
  if (m) {
    const h = hourWord(m[1].toLowerCase());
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
export function parseRemindAt(text: string | null | undefined, now: Date = new Date()): Date | null {
  if (!text) return null;
  const s = text.replace(/[٠-٩]/g, (d) => AR_DIGITS[d] ?? d);

  const rel = findRelative(s);
  if (rel !== null && rel > 0 && rel <= 24 * 60) return new Date(now.getTime() + rel * MIN);

  const clock = findClock(s);
  if (!clock) return null;
  let { h } = clock;
  const { m } = clock;
  const tomorrow = TOMORROW.test(s);
  const pm = PM.test(s);
  const am = AM.test(s);
  const noon = NOON.test(s);

  if (h === 24) h = 0;
  if (pm && h < 12) h += 12;
  else if (am && h === 12) h = 0;
  else if (noon && h >= 1 && h <= 4) h += 12;

  // "الآن" بتوقيت الإمارات كأنه UTC، ثم نرجع للـ UTC الحقيقي
  const local = new Date(now.getTime() + UAE_OFFSET_MS);
  const at = (hour: number, plusDays: number) =>
    new Date(
      Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + plusDays, hour, m) - UAE_OFFSET_MS,
    );

  const explicit = pm || am || noon || h > 12 || h === 0;
  if (tomorrow) {
    // بكرا الساعة 3 بلا صبح/مسا: الأرجح بعد الظهر (قلّما يُضبط تذكير قبل 7 الصبح)
    return at(!explicit && h < 7 ? h + 12 : h, 1);
  }
  if (explicit) {
    const t = at(h, 0);
    return t.getTime() > now.getTime() ? t : at(h, 1);
  }
  // بلا صبح/مسا: أقرب وقت قادم من الاثنين (9 الصبح أو 9 المسا)
  const options = [at(h % 12, 0), at((h % 12) + 12, 0), at(h % 12, 1)];
  return options.find((t) => t.getTime() > now.getTime()) ?? options[2];
}
