import { NextRequest, NextResponse } from "next/server";
import { createDemoCycle } from "@/lib/demo";
import { COOKIE_NAME } from "@/lib/session";

// زر "Load 30-Day Demo Data": ينشئ دورة تجريبية جديدة ويسجّل الدخول بها.
// شاشة الترحيب تظهر كالمعتاد لأن الإفصاح عن البيانات لا يُتجاوز حتى في الديمو.
export const maxDuration = 30;

export async function POST(_req: NextRequest) {
  const code = await createDemoCycle();

  const res = NextResponse.json({ ok: true, code });
  res.cookies.set(COOKIE_NAME, code, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 31 });
  return res;
}
