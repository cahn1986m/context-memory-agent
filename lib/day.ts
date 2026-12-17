// حدود يوم الإمارات (UTC+4، بلا توقيت صيفي). بلا import حتى تُختبر مباشرة.
const UAE_OFFSET_MS = 4 * 3600_000;

/** بداية اليوم الحالي بتوقيت الإمارات، كتاريخ UTC */
export function uaeDayStart(now: Date = new Date()): Date {
  const l = new Date(now.getTime() + UAE_OFFSET_MS);
  return new Date(Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate()) - UAE_OFFSET_MS);
}

/** الساعة الحالية بتوقيت الإمارات (0 إلى 23) */
export function uaeHour(now: Date = new Date()): number {
  return new Date(now.getTime() + UAE_OFFSET_MS).getUTCHours();
}
