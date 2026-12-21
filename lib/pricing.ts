// أسعار التقدير بالدولار، من صفحات الأسعار الرسمية:
// Groq whisper-large-v3-turbo: $0.04 للساعة، والحد الأدنى للفوترة 10 ثوانٍ لكل طلب (لم يعد مستخدماً للتفريغ).
// ElevenLabs Scribe (scribe_v1): $0.20 لكل ساعة صوت حسب صفحة التسعير الرسمية.
//   يمكن تغيير السعر دون تعديل الكود عبر ELEVENLABS_SCRIBE_USD_PER_HOUR.
// Anthropic Claude Haiku 4.5: $1 لكل مليون رمز إدخال، و$5 لكل مليون رمز إخراج.
// راجع هذه الأرقام دورياً، فالأسعار قد تتغير.
export const PRICES = {
  groqTurboPerHour: 0.04,
  groqMinBillSeconds: 10,
  elevenScribePerHour: 0.2,
  claudeHaikuInPerMTok: 1,
  claudeHaikuOutPerMTok: 5,
} as const;

/** معدل ElevenLabs بالساعة: متغير البيئة إن كان رقماً موجباً، وإلا السعر المدرج رسمياً */
export function elevenScribePerHour(): number {
  const v = Number(process.env.ELEVENLABS_SCRIBE_USD_PER_HOUR);
  return Number.isFinite(v) && v > 0 ? v : PRICES.elevenScribePerHour;
}

export function groqCost(seconds: number): number {
  const billed = Math.max(seconds, PRICES.groqMinBillSeconds);
  return (billed / 3600) * PRICES.groqTurboPerHour;
}

export function elevenCost(seconds: number): number {
  return (seconds / 3600) * elevenScribePerHour();
}

/**
 * مدة الصوت التقديرية من حجم الملف، لأن استجابة ElevenLabs لا تُعطي المدة هنا.
 * معدلات تقريبية: WAV بـ 16 بت/16 كيلوهرتز أحادي ≈ 32 كيلوبايت/ثانية، وWebM/Opus أو M4A ≈ 3 كيلوبايت/ثانية (24 كيلوبت/ث).
 */
export function estimateSecondsFromBytes(bytes: number, mime: string): number {
  const bytesPerSecond = mime.includes("wav") ? 32000 : 3000;
  return bytes / bytesPerSecond;
}

/** Claude Sonnet (للأسئلة): $3 إدخال و$15 إخراج لكل مليون رمز. Haiku للباقي */
export function claudeCostFor(model: string, inputTokens: number, outputTokens: number): number {
  // Sonnet 5.5: 2$ دخول و10$ خروج لكل مليون؛ الأقدم 3$/15$
  if (/sonnet-5/.test(model)) return (inputTokens * 2 + outputTokens * 10) / 1_000_000;
  if (model.includes("sonnet")) return (inputTokens * 3 + outputTokens * 15) / 1_000_000;
  return claudeCost(inputTokens, outputTokens);
}

export function claudeCost(inputTokens: number, outputTokens: number): number {
  return (inputTokens * PRICES.claudeHaikuInPerMTok + outputTokens * PRICES.claudeHaikuOutPerMTok) / 1_000_000;
}
