// إشعارات الهاتف (Web Push). المفاتيح من متغيرات الخادم VAPID_PUBLIC_KEY و VAPID_PRIVATE_KEY.
// الرسالة مشفّرة بين الخادم والهاتف: خدمة الإشعارات (Google على أندرويد) لا تقرأ محتواها.
import webpush from "web-push";
import { prisma } from "./db";

export function vapidPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY?.trim() || null;
}

let ready: boolean | null = null;
function setup(): boolean {
  if (ready !== null) return ready;
  const pub = vapidPublicKey();
  const priv = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!pub || !priv) return (ready = false);
  webpush.setVapidDetails(process.env.VAPID_SUBJECT?.trim() || "https://context-memory-agent.vercel.app", pub, priv);
  return (ready = true);
}

export type PushMessage = { title: string; body: string; url?: string; tag?: string };

/** يرسل إشعاراً لكل أجهزة المستخدم. يحذف اشتراك الجهاز الذي لم يعد موجوداً. يعيد عدد الأجهزة التي وصلها.
 *  msg دالة إن اختلف النص بحسب لغة الجهاز */
export async function pushToCycle(cycleId: string, m: PushMessage | ((lang: string) => PushMessage)): Promise<number> {
  if (!setup()) return 0;
  const subs = await prisma.pushSub.findMany({ where: { cycleId } });
  let sent = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(typeof m === "function" ? m(s.lang) : m),
        { TTL: 3600, urgency: "normal" },
      );
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await prisma.pushSub.deleteMany({ where: { id: s.id } });
      else console.warn("[push] send failed", code ?? "?");
    }
  }
  return sent;
}
