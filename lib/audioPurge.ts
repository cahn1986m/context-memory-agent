import { prisma } from "./db";
import { AUDIO_RULE_FROM, expiryCutoff, underRule } from "./audioRetention";

/** يحذف تسجيل ملاحظة واحدة (بعد قياسه) إن كان تحت القاعدة الجديدة. النص يبقى */
export async function deleteClip(entryId: string, createdAt: Date): Promise<boolean> {
  if (!underRule(createdAt)) return false;
  await prisma.$transaction([
    prisma.audioClip.deleteMany({ where: { entryId } }),
    prisma.entry.update({ where: { id: entryId }, data: { audioMime: null } }),
  ]);
  return true;
}

/** يحذف التسجيلات التي فشل قياسها ومرّ عليها 24 ساعة. يعيد عدد المحذوف */
export async function purgeExpiredClips(now: Date = new Date()): Promise<number> {
  const old = await prisma.audioClip.findMany({
    where: { createdAt: { gte: AUDIO_RULE_FROM, lt: expiryCutoff(now) } },
    select: { entryId: true },
  });
  if (!old.length) return 0;
  const ids = old.map((c) => c.entryId);
  await prisma.$transaction([
    prisma.audioClip.deleteMany({ where: { entryId: { in: ids } } }),
    prisma.entry.updateMany({ where: { id: { in: ids } }, data: { audioMime: null } }),
  ]);
  console.info("[audio] expired recordings deleted", ids.length);
  return ids.length;
}
