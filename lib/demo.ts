import { prisma } from "./db";
import { CYCLE_DAYS, DAY_MS, newCode } from "./cycle";
import { simulateCycle } from "./simulate";
import { DEMO_PLAN } from "./plan";

/** ينشئ دورة تجريبية جديدة بـ30 يوماً من البيانات المحاكاة (لا يمس الدورات الأخرى) */
export async function createDemoCycle(): Promise<string> {
  const now = new Date();
  let code = newCode();
  for (let i = 0; i < 5 && (await prisma.cycle.findUnique({ where: { code } })); i++) code = newCode();

  const cycle = await prisma.cycle.create({
    data: {
      code,
      isDemo: true,
      startedAt: now,
      endsAt: new Date(now.getTime() + CYCLE_DAYS * DAY_MS),
      activeModules: DEMO_PLAN.activeModules,
      durationDays: DEMO_PLAN.durationDays,
      focusNote: DEMO_PLAN.focusNote,
    },
  });
  await simulateCycle(cycle.id);
  return code;
}

/**
 * إعادة ضبط الديمو: يحذف دورات الديمو فقط (وتسجيلاتها عبر الحذف المتتالي)،
 * ثم ينشئ دورة تجريبية نظيفة. لا يحذف الدورات الحقيقية.
 */
export async function resetDemo(): Promise<string> {
  await prisma.cycle.deleteMany({ where: { isDemo: true } });
  return createDemoCycle();
}
