import { prisma } from "@/lib/db";

export type UsageRow = {
  provider: "groq" | "anthropic" | "elevenlabs" | "google";
  model: string;
  kind: "transcribe" | "classify" | "markers" | "voice" | "life" | "lifeAsk" | "tts" | "tashkeel" | "monthly";
  seconds?: number;
  inputTokens?: number;
  outputTokens?: number;
  costUsd: number;
};

/** يسجّل الاستهلاك دون أي نص أو هوية مريض. فشل التسجيل لا يعطّل المريض */
export async function recordUsage(row: UsageRow): Promise<void> {
  try {
    await prisma.apiUsage.create({
      data: {
        provider: row.provider,
        model: row.model,
        kind: row.kind,
        seconds: row.seconds ?? null,
        inputTokens: row.inputTokens ?? null,
        outputTokens: row.outputTokens ?? null,
        costUsd: row.costUsd,
      },
    });
  } catch {
    // تجاهل: التقرير تقدير لا يجب أن يكسر الحفظ
  }
}
