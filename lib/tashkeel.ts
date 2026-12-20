// تشكيل النص العربي قبل القراءة بصوت فقط (الشاشة بتضل بلا تشكيل).
// Claude Haiku بيحط الحركات بدون ما يغيّر ولا كلمة. إذا غيّر شي، منرجع للنص الأصلي.

import { claudeKey, AI_MODEL } from "./ai";
import { prisma } from "./db";

import { sameText, hasArabic } from "./tashkeelText";

const PROMPT = `Add full Arabic diacritics (tashkeel) to the text so a text-to-speech voice pronounces it correctly.
The text is spoken Syrian/Levantine Arabic, sometimes with English words or numbers.
- Vowel it the way it is said in Damascus dialect, not formal Arabic.
- Do NOT change, add, remove, reorder or correct any word, letter, number, punctuation or English word.
- Return only the vowelled text, nothing else.`;

export type TashkeelCall = { text: string; usage: { inputTokens: number; outputTokens: number } | null };

export async function addTashkeel(text: string): Promise<TashkeelCall> {
  const key = claudeKey();
  if (!key || !hasArabic(text)) return { text, usage: null };
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: AI_MODEL,
        max_tokens: 1500,
        system: PROMPT,
        messages: [{ role: "user", content: text }],
      }),
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) return { text, usage: null };
    const data = (await res.json()) as { content?: { type?: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number } };
    const out = (data.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("").trim();
    const usage = data.usage ? { inputTokens: data.usage.input_tokens ?? 0, outputTokens: data.usage.output_tokens ?? 0 } : null;
    const ok = !!out && sameText(text, out);
    // نتيجة آخر تشكيل (مقبول أو مرفوض وعدد الحروف) بلا أي نص، حتى نعرف إذا عم يشتغل
    try {
      const value = `${new Date().toISOString()} ${ok ? "accepted" : "refused"} chars=${text.length}`;
      await prisma.appSetting.upsert({ where: { key: "lastTashkeel" }, create: { key: "lastTashkeel", value }, update: { value } });
    } catch {
      // تجاهل
    }
    return { text: ok ? out : text, usage };
  } catch {
    return { text, usage: null };
  }
}
