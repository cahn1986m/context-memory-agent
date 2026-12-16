import type { NextRequest } from "next/server";
import { prisma } from "./db";
import { tokenCode, tokenMatches } from "./patientPin";

export const COOKIE_NAME = "cm_code";
export const COOKIE_OPTS = { httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: 60 * 60 * 24 * 31 };

/** يعيد دورة المريض من الكوكي الموقّع، أو null إذا لم يسجّل الدخول. الكود وحده لا يكفي */
export async function cycleFromRequest(req: NextRequest) {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  const code = tokenCode(token);
  if (!code) return null;
  const cycle = await prisma.cycle.findUnique({ where: { code } });
  if (!cycle || !tokenMatches(token, cycle)) return null;
  return cycle;
}
