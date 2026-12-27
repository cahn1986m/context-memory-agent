// تقرير المستخدم الشهري: مشاكل واجهها وكيف طلع منها، ودروس، من ملاحظاته هو بس.
// المختص ما بيشوف هالقسم أبداً. بينحسب مرة باليوم ومنخزّنه، فالكلفة قليلة.

import { callTool, ASK_MODELS } from "./lifeAi";
import { claudeCostFor } from "./pricing";
import { recordUsage } from "./usage";
import { prisma } from "./db";

export type Problem = { problem: string; howOut: string | null };
export type Reflection = { problems: Problem[]; lessons: string[] };

const PROMPT = `You write one part of a user's private monthly summary in a voice-diary app. You get the user's own notes from the last 30 days, oldest first, each with its day.
- Find up to 4 problems or hard moments the user really talked about, and how they got out of each one, only if a later note says so. If no note says how it ended, set howOut to null (it is still open). Never invent an outcome.
- Then give up to 3 lessons. A lesson must follow from what happened in the notes (e.g. something that worked, a mistake that repeated). Say it as a plain observation to the user, not advice from outside. If the notes don't support a lesson, give fewer or none.
- Speak to the user ("you"). Language: "ar" = short spoken Syrian/Levantine Arabic, never formal Arabic and never Egyptian words; "en" = plain friendly English. Keep names as written in the notes.
- One short sentence per item. Do not mention health diagnoses. Do not add facts that are not in the notes.
- Use the monthly_reflection tool.`;

const TOOL = {
  name: "monthly_reflection",
  description: "Problems with how they ended, and lessons, from the user's own notes.",
  input_schema: {
    type: "object",
    properties: {
      problems: {
        type: "array",
        maxItems: 4,
        items: {
          type: "object",
          properties: { problem: { type: "string" }, howOut: { type: ["string", "null"] } },
          required: ["problem"],
        },
      },
      lessons: { type: "array", maxItems: 3, items: { type: "string" } },
    },
    required: ["problems", "lessons"],
  },
};

function s(v: unknown, max = 220): string | null {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim().slice(0, max);
  return t || null;
}

export function sanitizeReflection(input: unknown): Reflection | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  const problems = (Array.isArray(o.problems) ? o.problems : [])
    .slice(0, 4)
    .map((p) => {
      const r = (p ?? {}) as Record<string, unknown>;
      const problem = s(r.problem);
      return problem ? { problem, howOut: s(r.howOut) } : null;
    })
    .filter((p): p is Problem => !!p);
  const lessons = (Array.isArray(o.lessons) ? o.lessons : []).map((l) => s(l)).filter((l): l is string => !!l).slice(0, 3);
  return { problems, lessons };
}

const MAX_CHARS = 9000;

/** يحسب مرة باليوم لكل مستخدم ولغة، وبيرجع المخزّن بقية اليوم */
export async function monthlyReflection(
  cycleId: string,
  lang: "ar" | "en",
  notes: { day: number; text: string }[],
  today: string,
): Promise<Reflection> {
  const key = `monthly:${cycleId}:${lang}`;
  try {
    const row = await prisma.appSetting.findUnique({ where: { key } });
    if (row) {
      const saved = JSON.parse(row.value) as { day?: string; r?: unknown };
      const r = sanitizeReflection(saved.r);
      if (saved.day === today && r) return r;
    }
  } catch {
    // نحسب من جديد
  }
  if (notes.length < 3) return { problems: [], lessons: [] };

  let body = "";
  for (const n of notes) {
    const line = `Day ${n.day}: ${n.text}\n`;
    if (body.length + line.length > MAX_CHARS) break;
    body += line;
  }
  const user = `Language: ${lang}\n\nNotes:\n${body}`;
  let result: Reflection | null = null;
  for (const m of ASK_MODELS) {
    const r = await callTool(PROMPT, TOOL, user, 900, m);
    if (r.usage) {
      await recordUsage({
        provider: "anthropic",
        model: m,
        kind: "monthly",
        inputTokens: r.usage.inputTokens,
        outputTokens: r.usage.outputTokens,
        costUsd: claudeCostFor(m, r.usage.inputTokens, r.usage.outputTokens),
      });
    }
    if (r.ok) {
      result = sanitizeReflection(r.input);
      if (result) break;
    }
  }
  const out = result ?? { problems: [], lessons: [] };
  if (result) {
    try {
      const value = JSON.stringify({ day: today, r: out });
      await prisma.appSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
    } catch {
      // بلا تخزين
    }
  }
  return out;
}
