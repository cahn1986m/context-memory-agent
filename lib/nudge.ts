// أوقات إشعارات اليوم بتوقيت الإمارات (UTC+4). دوال صافية للاختبار.
// 10 الصبح: خطة اليوم. 3 العصر: "سجّل ملاحظتك". 8 المسا: سؤال المسا "شو خطتك لبكرا؟".
// هذا الملف بلا أي import حتى يمكن اختباره مباشرة بـ node --test.

export const NUDGE_HOURS_UAE = [10, 15, 20];
export const MORNING_HOUR_UAE = 10;
export const EVENING_HOUR_UAE = 20;

export type SlotKind = "morning" | "nudge" | "evening";

/** نوع آخر وقت حلّ: خطة الصبح، أو التذكير بالتسجيل، أو سؤال المسا */
export function slotKind(now: Date): SlotKind | null {
  const slot = currentSlot(now);
  if (!slot) return null;
  const h = new Date(slot.getTime() + UAE_OFFSET_MS).getUTCHours();
  return h === MORNING_HOUR_UAE ? "morning" : h === EVENING_HOUR_UAE ? "evening" : "nudge";
}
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
 * خطة الصبح وسؤال المسا يُرسلان دائماً (فيهما شي جديد للمستخدم)، والتخطي فقط لـ"سجّل ملاحظتك".
 */
export function nudgeDue(now: Date, lastNudgeAt: Date | null, lastEntryAt: Date | null): "send" | "skip" | "none" {
  const slot = currentSlot(now);
  if (!slot) return "none";
  if (now.getTime() - slot.getTime() > LATE_MS) return "none";
  if (lastNudgeAt && lastNudgeAt.getTime() >= slot.getTime()) return "none";
  if (slotKind(now) !== "nudge") return "send";
  if (lastEntryAt && slot.getTime() - lastEntryAt.getTime() < RECENT_MS) return "skip";
  return "send";
}
