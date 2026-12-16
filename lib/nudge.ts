// أوقات إشعار "سجّل ملاحظتك" بتوقيت الإمارات (UTC+4). دوال صافية للاختبار.
// هذا الملف بلا أي import حتى يمكن اختباره مباشرة بـ node --test.

export const NUDGE_HOURS_UAE = [10, 15, 20];
const UAE_OFFSET_MS = 4 * 3600_000;
/** بعد هذه المدة من وقت الإشعار لا يُرسل متأخراً */
const LATE_MS = 60 * 60_000;
/** إن سجّل المستخدم خلال هذه المدة قبل الوقت، لا داعي للإشعار */
const RECENT_MS = 2 * 3600_000;

/** آخر وقت إشعار حلّ (UTC) عند now، أو null قبل أول وقت باليوم */
export function currentSlot(now: Date): Date | null {
  const local = new Date(now.getTime() + UAE_OFFSET_MS);
  const h = local.getUTCHours();
  const past = NUDGE_HOURS_UAE.filter((x) => x <= h);
  if (!past.length) return null;
  const hour = past[past.length - 1];
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), hour) - UAE_OFFSET_MS);
}

/**
 * send: أرسل الآن. skip: حلّ الوقت لكن المستخدم سجّل قبل قليل، فيُعلَّم بلا إشعار. none: لا شيء.
 */
export function nudgeDue(now: Date, lastNudgeAt: Date | null, lastEntryAt: Date | null): "send" | "skip" | "none" {
  const slot = currentSlot(now);
  if (!slot) return "none";
  if (now.getTime() - slot.getTime() > LATE_MS) return "none";
  if (lastNudgeAt && lastNudgeAt.getTime() >= slot.getTime()) return "none";
  if (lastEntryAt && slot.getTime() - lastEntryAt.getTime() < RECENT_MS) return "skip";
  return "send";
}
