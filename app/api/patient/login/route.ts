import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { COOKIE_NAME, COOKIE_OPTS } from "@/lib/session";
import { hashPin, verifyPin, validPin, sessionToken, PIN_MAX_FAILS, PIN_LOCK_MIN } from "@/lib/patientPin";

export const dynamic = "force-dynamic";

// دخول المريض على خطوتين: الكود، ثم الرقم السري.
// أول مرة (لا رقم بعد): يختار المريض رقماً من 4 أرقام. بعدها: يدخله كل مرة على جهاز جديد.
// الديمو يدخل بالكود وحده.
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { code?: unknown; pin?: unknown; newPin?: unknown };
  const code = String(body.code ?? "").trim().toUpperCase();
  if (!code) return NextResponse.json({ error: "errCodeMissing" }, { status: 400 });

  const cycle = await prisma.cycle.findUnique({ where: { code } });
  if (!cycle) return NextResponse.json({ error: "errInvalidCode" }, { status: 404 });
  if (cycle.status !== "active") return NextResponse.json({ error: "errCycleEnded" }, { status: 403 });

  const signIn = (c: { code: string; isDemo: boolean; pinHash: string | null }) => {
    const token = sessionToken(c);
    const res = NextResponse.json({ ok: true });
    if (token) res.cookies.set(COOKIE_NAME, token, COOKIE_OPTS);
    return res;
  };

  if (cycle.isDemo) return signIn(cycle);

  // أول دخول: اختيار الرقم السري
  if (!cycle.pinHash) {
    if (body.newPin === undefined) {
      return NextResponse.json({ step: "setPin", resetAt: cycle.pinResetAt?.toISOString() ?? null });
    }
    if (!validPin(body.newPin)) return NextResponse.json({ error: "errPinFormat" }, { status: 400 });
    const pinHash = hashPin(body.newPin);
    // لا نكتب فوق رقم اختاره أحد آخر للتو
    const res = await prisma.cycle.updateMany({ where: { id: cycle.id, pinHash: null }, data: { pinHash, pinFails: 0, pinLockedUntil: null } });
    if (!res.count) return NextResponse.json({ step: "pin" });
    return signIn({ ...cycle, pinHash });
  }

  const now = new Date();
  if (cycle.pinLockedUntil && cycle.pinLockedUntil > now) {
    const minutes = Math.ceil((cycle.pinLockedUntil.getTime() - now.getTime()) / 60000);
    return NextResponse.json({ error: "errPinLocked", minutes }, { status: 429 });
  }
  if (body.pin === undefined) return NextResponse.json({ step: "pin" });

  if (!verifyPin(String(body.pin), cycle.pinHash)) {
    const fails = cycle.pinFails + 1;
    const lock = fails >= PIN_MAX_FAILS;
    await prisma.cycle.update({
      where: { id: cycle.id },
      data: lock ? { pinFails: 0, pinLockedUntil: new Date(now.getTime() + PIN_LOCK_MIN * 60000) } : { pinFails: fails },
    });
    if (lock) return NextResponse.json({ error: "errPinLocked", minutes: PIN_LOCK_MIN }, { status: 429 });
    return NextResponse.json({ error: "errPinWrong", left: PIN_MAX_FAILS - fails }, { status: 401 });
  }
  if (cycle.pinFails || cycle.pinLockedUntil) {
    await prisma.cycle.update({ where: { id: cycle.id }, data: { pinFails: 0, pinLockedUntil: null } });
  }
  return signIn(cycle);
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_NAME, "", { path: "/", maxAge: 0 });
  return res;
}
