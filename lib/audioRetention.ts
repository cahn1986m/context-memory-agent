// مدة بقاء التسجيل الصوتي. التسجيل يُستخدم للتفريغ ولقياس الصوت ثم يُحذف من قاعدة البيانات.
// يبقى النص المكتوب وأرقام قياس الصوت (VoiceCheck) فقط.
// دوال صافية هنا، والحذف الفعلي في lib/audioPurge.ts

/** إن فشل القياس يبقى التسجيل حتى ينجح زر "قِس التسجيلات الآن" أو تمر 24 ساعة، أيهما أسبق */
export const AUDIO_KEEP_HOURS = 24;

/**
 * القاعدة الجديدة تشمل التسجيلات من هذا الوقت فصاعداً فقط.
 * التسجيلات الأقدم موجودة قبل التغيير ولا تُحذف إلا بقرار صاحب المشروع.
 */
export const AUDIO_RULE_FROM = new Date("2026-12-15T14:40:00Z");

/** هل يُحذف التسجيل فوراً بعد محاولة القياس؟ نعم عند النجاح، أو إن كان قصيراً لا يُقاس أبداً */
export function deleteAfterMeasure(measured: boolean, problem: string | null): boolean {
  return measured || problem === "fewWords";
}

/** هل التسجيل تحت القاعدة الجديدة؟ */
export function underRule(createdAt: Date): boolean {
  return createdAt.getTime() >= AUDIO_RULE_FROM.getTime();
}

/** آخر وقت إنشاء يُسمح ببقائه: ما قبله (وضمن القاعدة) يُحذف */
export function expiryCutoff(now: Date = new Date()): Date {
  return new Date(now.getTime() - AUDIO_KEEP_HOURS * 3600_000);
}

/** هل انتهت مهلة هذا التسجيل؟ */
export function isExpired(createdAt: Date, now: Date = new Date()): boolean {
  return underRule(createdAt) && createdAt.getTime() < expiryCutoff(now).getTime();
}
