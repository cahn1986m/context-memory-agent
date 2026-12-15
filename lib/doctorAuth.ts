// كلمة سر بوابة الطبيب ورؤية الديمو. دوال صافية بلا قاعدة بيانات (تُختبر وحدها).
// الدخول الكامل: كوكي يحمل بصمة HMAC من كلمة السر (DOCTOR_PASSWORD على Vercel)، فلا تُحفظ كلمة السر نفسها
// في المتصفح، وتغيير كلمة السر يُلغي كل الدخولات القديمة.
// رؤية الديمو: كوكي بأكواد دورات الديمو التي فُتحت من هذا المتصفح فقط، فيرى الزائر (أو الحَكَم) ديمو نفسه لا غير.
import { createHmac, timingSafeEqual } from "node:crypto";

export const DOC_COOKIE = "cm_doc";
export const DEMO_COOKIE = "cm_doc_demo";
/** مدة بقاء دخول الطبيب: 7 أيام */
export const DOC_MAX_AGE = 60 * 60 * 24 * 7;
/** أكثر عدد أكواد ديمو يتذكرها المتصفح */
export const DEMO_MAX_CODES = 5;

export type DoctorAccess = { full: boolean; demoCodes: string[] };

/** كلمة السر من البيئة، أو null إن لم تُضبط (فيبقى الدخول الكامل مقفلاً) */
export function configuredPassword(env: string | undefined = process.env.DOCTOR_PASSWORD): string | null {
  const p = env?.trim();
  return p ? p : null;
}

/** بصمة الدخول التي تُحفظ في الكوكي */
export function doctorToken(password: string): string {
  return createHmac("sha256", password).update("molahaza-doctor-v1").digest("hex");
}

/** مقارنة بزمن ثابت (لا تكشف طول ولا أحرف كلمة السر) */
function sameText(a: string, b: string): boolean {
  const ha = createHmac("sha256", "cmp").update(a).digest();
  const hb = createHmac("sha256", "cmp").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function passwordMatches(given: string, password: string | null): boolean {
  if (!password || !given) return false;
  return sameText(given.trim(), password);
}

export function tokenValid(token: string | undefined, password: string | null): boolean {
  if (!password || !token) return false;
  return sameText(token, doctorToken(password));
}

const CODE_RE = /^CM-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

export function parseDemoCodes(v: string | undefined): string[] {
  if (!v) return [];
  return [...new Set(decodeURIComponent(v).split(",").map((s) => s.trim().toUpperCase()).filter((s) => CODE_RE.test(s)))].slice(
    -DEMO_MAX_CODES,
  );
}

/** يضيف كود ديمو جديد ويبقي آخر 5 فقط */
export function addDemoCode(v: string | undefined, code: string): string {
  const list = parseDemoCodes(v).filter((c) => c !== code.toUpperCase());
  list.push(code.toUpperCase());
  return list.slice(-DEMO_MAX_CODES).join(",");
}

export function accessFrom(
  get: (name: string) => string | undefined,
  password: string | null = configuredPassword(),
): DoctorAccess {
  return { full: tokenValid(get(DOC_COOKIE), password), demoCodes: parseDemoCodes(get(DEMO_COOKIE)) };
}

/** هل يحق له فتح هذه الدورة؟ الدخول الكامل يفتح الكل، ورؤية الديمو تفتح ديمو هذا المتصفح فقط */
export function canSeeCycle(a: DoctorAccess, cycle: { code: string; isDemo: boolean }): boolean {
  return a.full || (cycle.isDemo && a.demoCodes.includes(cycle.code));
}

export function hasAnyAccess(a: DoctorAccess): boolean {
  return a.full || a.demoCodes.length > 0;
}
