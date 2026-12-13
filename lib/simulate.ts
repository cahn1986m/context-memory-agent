import { prisma } from "./db";
import { CYCLE_DAYS, DAY_MS } from "./cycle";
import { extractContext } from "./context";

const TASK_TEXTS = [
  "Call the supplier at 10am",
  "Review the monthly sales report before noon",
  "Send the budget file to Mr. Khalid",
  "Team meeting with the manager on Thursday",
  "Prepare the client proposal for next week",
  "Finish the project timeline this week",
];
const NOTE_TEXTS = [
  "The office was busy today with many meetings",
  "Still waiting for a reply from finance",
  "A colleague helped me with the new file",
  "Needed more focus after lunch",
];
const MONEY = [
  { kind: "expense", amount: 5, category: "food", note: "coffee with colleagues" },
  { kind: "expense", amount: 12, category: "transport", note: "taxi to the office" },
  { kind: "expense", amount: 40, category: "bills", note: "internet bill" },
  { kind: "expense", amount: 25, category: "health", note: "pharmacy" },
  { kind: "income", amount: 150, category: "other", note: "project payment received" },
];

const pick = <T,>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/**
 * يولّد بيانات تجريبية لدورة كاملة (30 يوماً) ويستبدل أي بيانات سابقة لها.
 * يشمل: حالة النوم والضغط، والمهام والملاحظات (مع إنجاز المهام)، والحركات المالية.
 * يستخدم createMany لتكون العملية سريعة على قاعدة بيانات سحابية وبيئة serverless.
 */
export async function simulateCycle(cycleId: string, startDaysAgo = CYCLE_DAYS - 1) {
  await prisma.transaction.deleteMany({ where: { cycleId } });
  await prisma.entry.deleteMany({ where: { cycleId } });
  await prisma.checkIn.deleteMany({ where: { cycleId } });
  await prisma.focusCheck.deleteMany({ where: { cycleId } });
  await prisma.planActivity.deleteMany({ where: { cycleId } });

  // تمرين التنفس يُولَّد فقط إن كان ضمن خطة المريض
  const plan = await prisma.cycle.findUnique({ where: { id: cycleId }, select: { activeModules: true } });
  const withBreathing = !!plan?.activeModules.includes("breathing_20s");

  const startedAt = new Date(Date.now() - startDaysAgo * DAY_MS);
  await prisma.cycle.update({
    where: { id: cycleId },
    data: {
      status: "active",
      startedAt,
      endsAt: new Date(startedAt.getTime() + CYCLE_DAYS * DAY_MS),
      closedAt: null,
      reportSentAt: null,
    },
  });

  const checkIns: { cycleId: string; dayIndex: number; sleep: number; pressure: number }[] = [];
  const entries: {
    cycleId: string; dayIndex: number; text: string; source: string; kind: string; done: boolean;
    task: string | null; person: string | null; timing: string | null; createdAt: Date;
  }[] = [];
  const transactions: {
    cycleId: string; dayIndex: number; kind: string; amount: number; category: string; note: string; createdAt: Date;
  }[] = [];
  const focusChecks: {
    cycleId: string; dayIndex: number; avgReactionMs: number; variabilityMs: number; falseStarts: number;
  }[] = [];
  const planActivities: { cycleId: string; dayIndex: number; module: string }[] = [];

  for (let day = 1; day <= CYCLE_DAYS; day++) {
    const dayStart = startedAt.getTime() + (day - 1) * DAY_MS;
    const sleep = clamp(Math.round(2 + (Math.random() - 0.5) * 2), 1, 3);
    const pressure = clamp(Math.round(2 + (Math.random() - 0.5) * 2), 1, 3);
    checkIns.push({ cycleId, dayIndex: day, sleep, pressure });
    if (withBreathing && Math.random() < 0.6) planActivities.push({ cycleId, dayIndex: day, module: "breathing_20s" });

    // فحص التفاعل: تحسن بطيء مع الأيام، ويزيد زمنه وتذبذبه قليلاً مع نوم ضعيف وضغط مرتفع
    if (Math.random() < 0.7) {
      const poorSleep = 3 - sleep;
      const highPressure = pressure - 2;
      focusChecks.push({
        cycleId,
        dayIndex: day,
        avgReactionMs: Math.round(390 - day * 0.8 + poorSleep * 25 + highPressure * 20 + (Math.random() - 0.5) * 40),
        variabilityMs: Math.round(28 + poorSleep * 10 + highPressure * 6 + Math.random() * 12),
        falseStarts: Math.random() < 0.15 + highPressure * 0.1 ? 1 : 0,
      });
    }

    // بعض الأيام بلا نشاط، لتظهر وتيرة استخدام حقيقية
    if (Math.random() > 0.85) continue;

    // عدد البنود يتأثر قليلاً بالنوم وضغط العمل
    const items = clamp(Math.round(2 + (sleep - 2) * 0.5 - (pressure - 2) * 0.5 + (Math.random() - 0.5) * 2), 1, 5);
    for (let k = 0; k < items; k++) {
      const createdAt = new Date(dayStart + (8 + k) * 3600 * 1000);
      const roll = Math.random();
      if (roll < 0.5) {
        const text = pick(TASK_TEXTS);
        const ctx = extractContext(text);
        entries.push({
          cycleId, dayIndex: day, text, source: "text", kind: "task",
          // نسبة الإنجاز تتأثر بالنوم وضغط العمل
          done: Math.random() < clamp(0.6 + 0.1 * (sleep - 2) - 0.1 * (pressure - 2), 0.1, 0.95),
          task: ctx.task, person: ctx.person, timing: ctx.timing, createdAt,
        });
      } else if (roll < 0.75) {
        entries.push({
          cycleId, dayIndex: day, text: pick(NOTE_TEXTS), source: "voice", kind: "note", done: false,
          task: null, person: null, timing: null, createdAt,
        });
      } else {
        const m = pick(MONEY);
        transactions.push({ cycleId, dayIndex: day, kind: m.kind, amount: m.amount, category: m.category, note: m.note, createdAt });
      }
    }
  }

  await prisma.checkIn.createMany({ data: checkIns });
  if (focusChecks.length) await prisma.focusCheck.createMany({ data: focusChecks });
  if (planActivities.length) await prisma.planActivity.createMany({ data: planActivities });
  if (entries.length) await prisma.entry.createMany({ data: entries });
  if (transactions.length) await prisma.transaction.createMany({ data: transactions });

  return { days: CYCLE_DAYS, entries: entries.length, transactions: transactions.length };
}
