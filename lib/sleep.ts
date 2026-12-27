// النوم من الصوت: "فايت نام" = وقت النوم، "هلق فقت" أو "عم اعمل القهوة" = وقت الصحيان.
// ليلة بلا الملاحظتين = ما في بيانات، وما منخمّن. دوال صافية بلا import.

const UAE_OFFSET_MS = 4 * 3600_000;
const HOUR = 3600_000;

const BED: RegExp[] = [
  /(فايت|فايته|فايتة|رايح|رايحه|رايحة)\s*(ا|إ)?نام/u,
  /(بدي|رح|راح)\s*(ا|إ)?نام\s*(هلق|هلأ|هلا|هلّق|هلّأ)/u,
  /(هلق|هلأ|هلّق|هلّأ)\s*(رح|بدي)?\s*(ا|إ)?نام/u,
  /تصبح(وا|ي)?\s*على\s*خير/u,
  /\b(going|off|heading|headed)\s+to\s+(sleep|bed)\b/i,
  /\bgoing\s+to\s+bed\b/i,
  /\bgood\s*night\b/i,
];

const WAKE: RegExp[] = [
  /(هلق|هلأ|هلّق|هلّأ|توني|لسا|لسّا)?\s*(فقت|صحيت|قمت\s*من\s*النوم|فايق)/u,
  /عم\s*(ا|إ)?(عمل|سوي|سوّي|حضر|حضّر)\s*(ال)?قهو(ة|ه|تي)/u,
  /صباح\s*الخير/u,
  /\b(just\s+)?(woke\s+up|got\s+up|waking\s+up)\b/i,
  /\bmaking\s+(my\s+)?coffee\b/i,
  /\bgood\s+morning\b/i,
];

export type SleepEvent = { type: "bed" | "wake"; at: Date };

export function sleepEventOf(text: string): "bed" | "wake" | null {
  const t = text.trim();
  if (!t) return null;
  if (BED.some((r) => r.test(t))) return "bed";
  if (WAKE.some((r) => r.test(t))) return "wake";
  return null;
}

/** ساعة الإمارات (0–23.99) */
function uaeHour(d: Date): number {
  const ms = (d.getTime() + UAE_OFFSET_MS) % (24 * HOUR);
  return ms / HOUR;
}

export type Night = { bed: Date; wake: Date; hours: number };

/**
 * يركّب ليالي من ملاحظات النوم والصحيان: "فايت نام" بين 6 المسا و6 الصبح،
 * وأول "فقت" بعدها بين 3 و14 ساعة. إذا في "فايت نام" تانية قبل الصحيان، منعتمد الأخيرة.
 */
export function nightsFrom(events: SleepEvent[]): Night[] {
  const sorted = [...events].sort((a, b) => a.at.getTime() - b.at.getTime());
  const nights: Night[] = [];
  let bed: Date | null = null;
  for (const e of sorted) {
    if (e.type === "bed") {
      const h = uaeHour(e.at);
      bed = h >= 18 || h < 6 ? e.at : null;
      continue;
    }
    if (!bed) continue;
    const hours = (e.at.getTime() - bed.getTime()) / HOUR;
    if (hours >= 3 && hours <= 14) nights.push({ bed, wake: e.at, hours: Math.round(hours * 10) / 10 });
    bed = null;
  }
  return nights;
}

export const MIN_NIGHTS = 5;

export type SleepSummary = {
  nights: number;
  enough: boolean;
  avgHours: number | null;
  /** متوسط وقت النوم بالدقائق بعد 6 المسا (حتى ما يخرب منتصف الليل المتوسط) */
  avgBedMin: number | null;
};

export function summarizeSleep(nights: Night[]): SleepSummary {
  const n = nights.length;
  if (n < MIN_NIGHTS) return { nights: n, enough: false, avgHours: null, avgBedMin: null };
  const avgHours = Math.round((nights.reduce((a, x) => a + x.hours, 0) / n) * 10) / 10;
  const bedMins = nights.map((x) => {
    const h = uaeHour(x.bed);
    return Math.round(((h - 18 + 24) % 24) * 60);
  });
  const avgBedMin = Math.round(bedMins.reduce((a, x) => a + x, 0) / n);
  return { nights: n, enough: true, avgHours, avgBedMin };
}

/** "23:40" من الدقائق بعد 6 المسا */
export function clockFromBedMin(m: number): string {
  const total = (18 * 60 + m) % (24 * 60);
  const h = Math.floor(total / 60);
  const mm = total % 60;
  return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}
