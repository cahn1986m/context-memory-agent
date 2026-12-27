// يجمع بيانات آخر شهرين للتقرير الشهري، ويخزّن نسخة تقرير المختص الثابتة لما يبعتها المستخدم.

import { prisma } from "./db";
import { computeMonthly, specialistLines, patternLines, reportHash, MONTH_DAYS, type Monthly } from "./monthly";
import { sleepEventOf } from "./sleep";

const DAY = 24 * 3600_000;

export async function loadMonthly(cycleId: string, now = new Date()): Promise<{ m: Monthly; notes: { day: number; text: string }[] }> {
  const since = new Date(now.getTime() - 2 * MONTH_DAYS * DAY);
  const [entries, transactions, speech, life] = await Promise.all([
    prisma.entry.findMany({
      where: { cycleId, createdAt: { gt: since } },
      orderBy: { createdAt: "asc" },
      select: { text: true, kind: true, done: true, createdAt: true, dayIndex: true },
    }),
    prisma.transaction.findMany({
      where: { cycleId, createdAt: { gt: since } },
      select: { kind: true, amount: true, currency: true, category: true, createdAt: true },
    }),
    prisma.speechCheck
      .findMany({ where: { cycleId, createdAt: { gt: since } }, select: { mood: true, markers: true, createdAt: true } })
      .catch(() => [] as { mood: string | null; markers: unknown; createdAt: Date }[]),
    prisma.lifeItem
      .findMany({ where: { cycleId, createdAt: { gt: since } }, select: { kind: true, name: true, wish: true, createdAt: true } })
      .catch(() => [] as { kind: string; name: string; wish: boolean; createdAt: Date }[]),
  ]);
  const m = computeMonthly(
    {
      entries,
      transactions,
      speech: speech.map((s) => ({ mood: s.mood, markers: Array.isArray(s.markers) ? s.markers.length : 0, createdAt: s.createdAt })),
      life,
    },
    now,
  );
  const from = now.getTime() - MONTH_DAYS * DAY;
  const notes = entries
    .filter((e) => e.createdAt.getTime() > from && e.text !== "Voice note" && !sleepEventOf(e.text))
    .map((e) => ({ day: e.dayIndex, text: e.text }));
  return { m, notes };
}

export type SentReport = { sentAt: string; lang: "ar" | "en"; lines: string[]; hash: string };

export async function readSentReport(cycleId: string): Promise<SentReport | null> {
  try {
    const row = await prisma.appSetting.findUnique({ where: { key: `specialist:${cycleId}` } });
    if (!row) return null;
    const v = JSON.parse(row.value) as SentReport;
    return Array.isArray(v.lines) && typeof v.sentAt === "string" ? v : null;
  } catch {
    return null;
  }
}

export async function saveSentReport(cycleId: string, r: SentReport): Promise<void> {
  const key = `specialist:${cycleId}`;
  const value = JSON.stringify(r);
  await prisma.appSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

export { specialistLines, patternLines, reportHash };
