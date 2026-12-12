import type { NextRequest } from "next/server";
import { prisma } from "./db";

export const COOKIE_NAME = "cm_code";

/** يعيد دورة المريض من الكوكي، أو null إذا لم يسجّل الدخول */
export async function cycleFromRequest(req: NextRequest) {
  const code = req.cookies.get(COOKIE_NAME)?.value;
  if (!code) return null;
  return prisma.cycle.findUnique({ where: { code } });
}
