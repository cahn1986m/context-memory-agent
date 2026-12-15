import { NextRequest, NextResponse } from "next/server";
import { configuredPassword, doctorToken, passwordMatches, DOC_COOKIE, DOC_MAX_AGE } from "@/lib/doctorAuth";

// دخول بوابة الطبيب بكلمة السر المضبوطة على Vercel باسم DOCTOR_PASSWORD
export async function POST(req: NextRequest) {
  const password = configuredPassword();
  if (!password) return NextResponse.json({ error: "errDoctorNoPassword" }, { status: 503 });
  const body = await req.json().catch(() => ({}));
  const given = String(body.password ?? "").slice(0, 200);
  if (!passwordMatches(given, password)) {
    // تأخير بسيط يبطئ تجربة كلمات سر كثيرة
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.json({ error: "errDoctorWrongPassword" }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(DOC_COOKIE, doctorToken(password), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DOC_MAX_AGE,
  });
  return res;
}

// خروج: يمسح دخول الطبيب الكامل (رؤية الديمو تبقى)
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(DOC_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
