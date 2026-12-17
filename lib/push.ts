// إشعارات الهاتف (Web Push). المفاتيح من VAPID_PUBLIC_KEY و VAPID_PRIVATE_KEY، أو يصنعها التطبيق ويحفظها.
// الرسالة مشفّرة بين الخادم والهاتف: خدمة الإشعارات (Google على أندرويد) لا تقرأ محتواها.
import webpush from "web-push";
import { prisma } from "./db";

type Vapid = { publicKey: string; privateKey: string };
let cached: Vapid | null = null;

/**
 * مفاتيح الإشعارات: من متغيرات الخادم إن وُجدت، وإلا يصنعها التطبيق مرة واحدة ويحفظها في قاعدة البيانات
 * (جدول AppSetting) فلا يحتاج صاحب الموقع أي خطوة. تغييرها يُبطل اشتراكات الهواتف الحالية، فلا تُغيَّر.
 */
async function vapid(): Promise<Vapid> {
  if (cached) return cached;
  const pub = process.env.VAPID_PUBLIC_KEY?.trim();
  const priv = process.env.VAPID_PRIVATE_KEY?.trim();
  if (pub && priv) return (cached = { publicKey: pub, privateKey: priv });
  const row = await prisma.appSetting.findUnique({ where: { key: "vapid" } });
  if (row) return (cached = JSON.parse(row.value) as Vapid);
  const made = webpush.generateVAPIDKeys();
  // إن صنع طلبان المفاتيح بنفس اللحظة، يبقى الأول ويقرأ الثاني ما حُفظ
  await prisma.appSetting.createMany({ data: [{ key: "vapid", value: JSON.stringify(made) }], skipDuplicates: true });
  const saved = await prisma.appSetting.findUnique({ where: { key: "vapid" } });
  return (cached = saved ? (JSON.parse(saved.value) as Vapid) : made);
}

export async function vapidPublicKey(): Promise<string> {
  return (await vapid()).publicKey;
}

let ready = false;
async function setup(): Promise<void> {
  if (ready) return;
  const k = await vapid();
  webpush.setVapidDetails(process.env.VAPID_SUBJECT?.trim() || "https://context-memory-agent.vercel.app", k.publicKey, k.privateKey);
  ready = true;
}

/** important: تذكير مهمة. يُرسل بأولوية عالية حتى يصل بوقته والهاتف نائم، ويرجّ ويبقى ظاهراً حتى يُلمس */
export type PushMessage = { title: string; body: string; url?: string; tag?: string; important?: boolean };

/** يرسل إشعاراً لكل أجهزة المستخدم. يحذف اشتراك الجهاز الذي لم يعد موجوداً. يعيد عدد الأجهزة التي وصلها.
 *  msg دالة إن اختلف النص بحسب لغة الجهاز */
export async function pushToCycle(cycleId: string, m: PushMessage | ((lang: string) => PushMessage)): Promise<number> {
  await setup();
  const subs = await prisma.pushSub.findMany({ where: { cycleId } });
  let sent = 0;
  for (const s of subs) {
    try {
      const msg = typeof m === "function" ? m(s.lang) : m;
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(msg),
        msg.important ? { TTL: 4 * 3600, urgency: "high" } : { TTL: 3600, urgency: "normal" },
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
