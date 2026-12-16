import { NextRequest, NextResponse } from "next/server";
import { createDemoCycle } from "@/lib/demo";
import { COOKIE_NAME } from "@/lib/session";
import { sessionToken } from "@/lib/patientPin";
import { addDemoCode, DEMO_COOKIE } from "@/lib/doctorAuth";

// زر "Load 30-Day Demo Data": ينشئ دورة تجريبية جديدة ويسجّل الدخول بها.
// شاشة الترحيب تظهر كالمعتاد لأن الإفصاح عن البيانات لا يُتجاوز حتى في الديمو.
// ويفتح بوابة الطبيب على هذا الديمو فقط (بلا كلمة سر): المرضى الحقيقيون يحتاجون كلمة السر.
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const code = await createDemoCycle();

  const res = NextResponse.json({ ok: true, code });
  const opts = { httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: 60 * 60 * 24 * 31 };
  res.cookies.set(COOKIE_NAME, sessionToken({ code, isDemo: true, pinHash: null })!, opts);
  res.cookies.set(DEMO_COOKIE, addDemoCode(req.cookies.get(DEMO_COOKIE)?.value, code), opts);
  return res;
}
