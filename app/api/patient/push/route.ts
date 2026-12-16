import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { cycleFromRequest } from "@/lib/session";
import { pushToCycle, vapidPublicKey } from "@/lib/push";

export const dynamic = "force-dynamic";

// إشعارات الهاتف للمستخدم المسجّل: المفتاح العام، وحفظ اشتراك الجهاز، وتشغيل/إيقاف "سجّل ملاحظتك".

export async function GET(req: NextRequest) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  const devices = await prisma.pushSub.count({ where: { cycleId: cycle.id } });
  return NextResponse.json({ key: await vapidPublicKey(), devices, nudgesOn: cycle.nudgesOn });
}

const clip = (x: unknown, n: number) => (typeof x === "string" ? x.trim().slice(0, n) : "");

export async function POST(req: NextRequest) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  if (typeof body.nudgesOn === "boolean") {
    await prisma.cycle.update({ where: { id: cycle.id }, data: { nudgesOn: body.nudgesOn } });
  }

  const sub = body.subscription as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | undefined;
  if (sub) {
    const endpoint = clip(sub.endpoint, 1000);
    const p256dh = clip(sub.keys?.p256dh, 200);
    const auth = clip(sub.keys?.auth, 100);
    if (!endpoint.startsWith("https://") || !p256dh || !auth) {
      return NextResponse.json({ error: "errPushFailed" }, { status: 400 });
    }
    await prisma.pushSub.upsert({
      where: { endpoint },
      create: { cycleId: cycle.id, endpoint, p256dh, auth, lang: body.lang === "ar" ? "ar" : "en" },
      update: { cycleId: cycle.id, p256dh, auth, lang: body.lang === "ar" ? "ar" : "en" },
    });
    // إشعار تجربة فوري حتى يعرف المستخدم أنها تعمل
    if (body.test === true) {
      const ar = body.lang === "ar";
      await pushToCycle(cycle.id, {
        title: ar ? "ملاحظة" : "Molahaza",
        body: ar ? "الإشعارات مفعّلة. سنذكّرك بتسجيل ملاحظتك 3 مرات في اليوم." : "Notifications are on. We'll remind you to record a note 3 times a day.",
        url: "/patient",
        tag: "test",
      });
    }
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const endpoint = clip(body.endpoint, 1000);
  if (endpoint) await prisma.pushSub.deleteMany({ where: { cycleId: cycle.id, endpoint } });
  return NextResponse.json({ ok: true });
}
