// أسعار التقدير بالدولار، من صفحات الأسعار الرسمية:
// Groq whisper-large-v3-turbo: $0.04 للساعة، والحد الأدنى للفوترة 10 ثوانٍ لكل طلب.
// Anthropic Claude Haiku 4.5: $1 لكل مليون رمز إدخال، و$5 لكل مليون رمز إخراج.
// راجع هذه الأرقام دورياً، فالأسعار قد تتغير.
export const PRICES = {
  groqTurboPerHour: 0.04,
  groqMinBillSeconds: 10,
  claudeHaikuInPerMTok: 1,
  claudeHaikuOutPerMTok: 5,
} as const;

export function groqCost(seconds: number): number {
  const billed = Math.max(seconds, PRICES.groqMinBillSeconds);
  return (billed / 3600) * PRICES.groqTurboPerHour;
}

export function claudeCost(inputTokens: number, outputTokens: number): number {
  return (inputTokens * PRICES.claudeHaikuInPerMTok + outputTokens * PRICES.claudeHaikuOutPerMTok) / 1_000_000;
}
