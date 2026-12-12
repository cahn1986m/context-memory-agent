// صياغة سياق الملاحظة كجملة قابلة للنطق (تُستخدم في الواجهة فقط)

import type { Lang } from "./i18n";

export type SummaryEntry = {
  text: string;
  task: string | null;
  person: string | null;
  timing: string | null;
};

export function sentenceFor(e: SummaryEntry, lang: Lang): string {
  const parts = [e.task || e.text];
  if (e.person) parts.push(e.person);
  if (e.timing) parts.push(lang === "ar" ? `الموعد ${e.timing}` : `at ${e.timing}`);
  return `${parts.join(", ")}.`;
}

/** ملخص صوتي لقائمة ملاحظات مرتبة زمنياً */
export function summarize(entries: SummaryEntry[], title: string, lang: Lang): string {
  if (!entries.length) return `${title}: ${lang === "ar" ? "لا توجد ملاحظات مسجّلة." : "no notes recorded."}`;
  return `${title}. ${entries.map((e) => sentenceFor(e, lang)).join(" ")}`;
}
