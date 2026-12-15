import { NextRequest, NextResponse } from "next/server";
import { resetDemo } from "@/lib/demo";
import { accessFromRequest } from "@/lib/doctorSession";
import { addDemoCode, DEMO_COOKIE } from "@/lib/doctorAuth";

// يمسح كل دورات الديمو (لكل الزوار) ويولّد حالة تجريبية نظيفة بكود جديد: بكلمة السر فقط
export async function POST(req: NextRequest) {
  if (!accessFromRequest(req).full) return NextResponse.json({ error: "errDoctorLocked" }, { status: 401 });
  const code = await resetDemo();
  const res = NextResponse.json({ ok: true, code });
  res.cookies.set(DEMO_COOKIE, addDemoCode(undefined, code), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 31 });
  return res;
}
