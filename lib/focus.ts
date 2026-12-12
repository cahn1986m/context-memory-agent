// فحص التفاعل السريع: 5 جولات، كل جولة تنتظر لوناً أخضر ثم تُلمس فوراً.
// تُحسب ثلاثة أرقام فقط. لا تُحفظ الأزمنة الخام، ولا يُستنتج منها حكم طبي.

export const FOCUS_ROUNDS = 5;
export const REACTION_MIN_MS = 100;
export const REACTION_MAX_MS = 2500;
export const MAX_FALSE_STARTS = 20;

export type FocusSummary = {
  avgReactionMs: number;
  variabilityMs: number; // الانحراف المعياري لأزمنة الجولات
  falseStarts: number;
};

/** يتحقق من المدخلات ويحسب الملخص. يعيد null إن كانت القيم خارج النطاق */
export function summarizeFocus(reactions: unknown, falseStarts: unknown): FocusSummary | null {
  if (!Array.isArray(reactions) || reactions.length !== FOCUS_ROUNDS) return null;
  const xs = reactions.map((r) => (typeof r === "number" ? r : NaN));
  if (xs.some((x) => !Number.isFinite(x) || x < REACTION_MIN_MS || x > REACTION_MAX_MS)) return null;
  if (typeof falseStarts !== "number" || !Number.isInteger(falseStarts) || falseStarts < 0 || falseStarts > MAX_FALSE_STARTS) {
    return null;
  }
  const avg = xs.reduce((a, b) => a + b, 0) / xs.length;
  const variance = xs.reduce((a, b) => a + (b - avg) ** 2, 0) / xs.length;
  return {
    avgReactionMs: Math.round(avg),
    variabilityMs: Math.round(Math.sqrt(variance)),
    falseStarts,
  };
}
