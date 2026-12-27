// سقف الصوت الطبيعي (ElevenLabs): 30 سماع بالشهر لكل مستخدم، بعدها صوت التلفون.
// العداد بجدول الإعدادات، فما في تغيير على قاعدة البيانات.

export const VOICE_MONTHLY_CAP = 30;

/** مفتاح العداد: المستخدم + الشهر بتوقيت الإمارات */
export function voiceMonthKey(cycleId: string, now: Date): string {
  const l = new Date(now.getTime() + 4 * 3600_000);
  return `voice:${cycleId}:${l.getUTCFullYear()}-${String(l.getUTCMonth() + 1).padStart(2, "0")}`;
}
