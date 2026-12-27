import { randomUUID } from "crypto";
import { prisma } from "./db";
import { CYCLE_DAYS, DAY_MS } from "./cycle";
import { extractContext } from "./context";
import { generateDemoData, addDemoVoice, seededRandom, DEMO_SEED, DEMO_CUT_SEED, DEMO_VOICE_SEED } from "./simulateData";
import { buildClinical, isCoherentDecline } from "./clinical";
import { seedDemoLife } from "./demoLife";
import { seedDemoMonths } from "./demoMonths";

// بذرة مستقلة لعلامات الضغط والمزاج بالكلام، فما تتغير بقية أرقام الديمو
const DEMO_MOOD_SEED = 4242;

/** الديمو: علامات الضغط قليلة وموزعة بالتساوي على طول الدورة (كل ~20 جملة وحدة)، فتغيّر الكلام بالديمو ما بيجي من الضغط */
function demoMood(i: number, r: number): string {
  if (i % 20 === 9) return i % 40 === 9 ? "stressed" : "low";
  return r < 0.3 ? "positive" : r < 0.7 ? "calm" : "neutral";
}

/**
 * يولّد بيانات تجريبية لدورة كاملة (30 يوماً) ويستبدل أي بيانات سابقة لها.
 * يشمل: حالة النوم والضغط، والمهام والملاحظات (مع إنجاز المهام)، والحركات المالية،
 * مع تغيّر تدريجي بعد اليوم 17 حتى يظهر "الاتجاه" في تقرير الطبيب (انظر simulateData.ts).
 * يستخدم createMany لتكون العملية سريعة على قاعدة بيانات سحابية وبيئة serverless.
 */
export async function simulateCycle(cycleId: string, startDaysAgo = CYCLE_DAYS - 1) {
  try {
    await prisma.speechCheck.deleteMany({ where: { cycleId } });
  } catch {
    // الجدول غير موجود بعد: لا شيء لحذفه
  }
  try {
    await prisma.voiceCheck.deleteMany({ where: { cycleId } });
  } catch {
    // الجدول غير موجود بعد
  }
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

  // بذرة ثابتة: نفس المريض ونفس الأرقام المعتدلة بكل كبسة. فحص الاتساق يبقى كحماية إن تغيّر المولّد
  const rand = seededRandom(DEMO_SEED);
  const cutRand = seededRandom(DEMO_CUT_SEED);
  const { data: base } = generateDemoData({ cycleId, startedAt, days: CYCLE_DAYS, withBreathing, rand, cutRand }, (d) =>
    isCoherentDecline(
      buildClinical({
        checkIns: d.checkIns,
        entries: d.entries,
        transactions: d.transactions,
        focus: d.focusChecks,
        speech: d.speechChecks.map((x) => ({ dayIndex: x.dayIndex, kinds: x.markers.map((m) => m.kind) })),
      }),
    ),
  );
  // أرقام الصوت (الوقفات والتردد وسرعة الكلام) من بذرة مستقلة، فلا تتغير بقية الديمو
  const data = addDemoVoice(base, CYCLE_DAYS, seededRandom(DEMO_VOICE_SEED));
  // سياق المهام (المهمة، الشخص، التوقيت) يُستخرج من النص كما في الإدخال الحقيقي
  // نعطي كل بند رقماً مسبقاً حتى نربط به فحص الكلام (createMany لا يعيد الأرقام)
  const entries = data.entries.map((e) => {
    const id = randomUUID();
    if (e.kind !== "task") return { ...e, id, task: null, person: null, timing: null };
    const ctx = extractContext(e.text);
    return { ...e, id, task: ctx.task, person: ctx.person, timing: ctx.timing };
  });

  await prisma.checkIn.createMany({ data: data.checkIns });
  if (data.focusChecks.length) await prisma.focusCheck.createMany({ data: data.focusChecks });
  if (data.planActivities.length) await prisma.planActivity.createMany({ data: data.planActivities });
  if (entries.length) await prisma.entry.createMany({ data: entries });
  if (data.transactions.length) await prisma.transaction.createMany({ data: data.transactions });
  // فحوص الكلام (علامات الذاكرة). إن لم يكن الجدول موجوداً بعد، يكمل الديمو بدونها
  if (data.speechChecks.length) {
    const moodRand = seededRandom(DEMO_MOOD_SEED);
    try {
      await prisma.speechCheck.createMany({
        data: data.speechChecks.map((x, i) => ({
          cycleId: x.cycleId,
          dayIndex: x.dayIndex,
          source: x.source,
          method: "demo",
          markers: x.markers,
          mood: demoMood(i, moodRand()),
          entryId: x.entryIndex === null ? null : entries[x.entryIndex].id,
        })),
      });
    } catch {
      // تجاهل
    }
  }

  if (data.voiceChecks?.length) {
    try {
      await prisma.voiceCheck.createMany({
        data: data.voiceChecks.map(({ entryIndex, ...v }) => ({
          ...v,
          method: "demo",
          model: null,
          entryId: entries[entryIndex].id,
        })),
      });
    } catch {
      // تجاهل
    }
  }

  // ذاكرتك التانية: شهرين من الناس والأماكن (ملفات مكتوبة مباشرة، ما بتغيّر أرقام تقرير الطبيب)
  const life = await seedDemoLife(cycleId, startedAt);
  // شهر قبل الدورة + ملاحظات النوم بالصوت + قصص الضغط: للتقرير الشهري (هالشهر مقابل الماضي)
  await seedDemoMonths(cycleId, startedAt);
  // نفس المهمة المفتوحة مكررة بالديمو: الأقدم بتاخد صياغة تانية، فالقوائم ما بتبيّن مكررة
  await varyOpenDuplicates(cycleId);

  return { days: CYCLE_DAYS, entries: entries.length, transactions: data.transactions.length, life };
}

const TASK_VARIANTS: Record<string, string[]> = {
  "Call the supplier at 10am": ["Call the supplier about the late order", "Ask the supplier for the new price list"],
  "Review the monthly sales report before noon": ["Check the sales numbers with Omar", "Go over last week's sales figures"],
  "Send the budget file to Mr. Khalid": ["Send the updated invoice to Mr. Khalid", "Email Mr. Khalid the cost summary"],
  "Team meeting with the manager on Thursday": ["Book a room for the team meeting", "Prepare notes for the manager"],
  "Prepare the client proposal for next week": ["Draft the quote for the new client", "Finish the client's price offer"],
  "Finish the project timeline this week": ["Update the project plan dates", "Share the timeline with the team"],
  "Send the weekly update to the team": ["Write the weekly notes for the team", "Share the week's numbers with the team"],
  "Book the car service": ["Call the garage about the car", "Check the car's tyres"],
  "Pay the electricity bill": ["Pay the water bill", "Pay the internet bill"],
  "Call the supplier about the delivery": ["Ask the supplier when the boxes arrive", "Confirm the delivery date"],
  "Buy a birthday gift for Sara": ["Order the cake for Sara's birthday", "Buy a card for Sara"],
  "Renew the gym membership": ["Book a session with the trainer", "Pay the swimming club fee"],
  "Prepare slides for Monday's meeting": ["Print the handouts for Monday", "Send the agenda for Monday"],
  "Pick up the dry cleaning": ["Pick up the shoes from the repair shop", "Collect the parcel from the post office"],
};

const EXTRA_TASKS = [
  "Return the library books",
  "Fix the kitchen tap",
  "Call the bank about the card",
  "Buy new school shoes for the kids",
  "Clean the car",
  "Reply to the landlord's email",
  "Back up the phone photos",
  "Change the AC filter",
  "Book the kids' dentist visit",
  "Send the photos to the family group",
  "Order printer ink",
  "Pay the parking fine",
];

async function varyOpenDuplicates(cycleId: string): Promise<void> {
  const open = await prisma.entry.findMany({
    where: { cycleId, kind: "task", done: false },
    orderBy: { createdAt: "desc" },
    select: { id: true, text: true },
  });
  const seen = new Map<string, number>();
  let extra = 0;
  for (const e of open) {
    const n = seen.get(e.text) ?? 0;
    seen.set(e.text, n + 1);
    if (n === 0) continue;
    const alt = TASK_VARIANTS[e.text]?.[n - 1] ?? EXTRA_TASKS[extra++];
    if (alt) await prisma.entry.update({ where: { id: e.id }, data: { text: alt } });
  }
}
