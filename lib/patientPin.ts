// الرقم السري للمريض وكوكي جلسته. دوال صافية بلا قاعدة بيانات (تُختبر وحدها).
// الكود وحده لم يعد يكفي للدخول: الطبيب يعرف الكود لأنه هو من ولّده، فالمريض يختار رقماً سرياً
// من 4 أرقام أول مرة يدخل، ولا يُحفظ إلا بصمته (scrypt مع ملح). الكوكي موقّع بـ HMAC ومربوط ببصمة
// الرقم، فلا يمكن صنعه يدوياً من الكود، وإعادة ضبط الرقم تُلغي كل الجلسات القديمة.
// دورات الديمو بلا رقم سري حتى يجربها أي أحد (والحكّام) بضغطة.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const PIN_RE = /^\d{4}$/;
/** بعد 5 محاولات خاطئة يُقفل الدخول 15 دقيقة */
export const PIN_MAX_FAILS = 5;
export const PIN_LOCK_MIN = 15;

export function validPin(p: unknown): p is string {
  return typeof p === "string" && PIN_RE.test(p);
}

/** بصمة الرقم: "ملح:بصمة" */
export function hashPin(pin: string): string {
  const salt = randomBytes(16).toString("hex");
  const h = scryptSync(pin, salt, 32).toString("hex");
  return `${salt}:${h}`;
}

export function verifyPin(pin: string, stored: string | null | undefined): boolean {
  if (!stored || !validPin(pin)) return false;
  const [salt, h] = stored.split(":");
  if (!salt || !h) return false;
  const a = scryptSync(pin, salt, 32);
  const b = Buffer.from(h, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** سرّ التوقيع: SESSION_SECRET إن وُجد، وإلا رابط قاعدة البيانات (سرّ على الخادم فقط) */
export function sessionSecret(env: NodeJS.ProcessEnv = process.env): string {
  return env.SESSION_SECRET?.trim() || env.DATABASE_URL?.trim() || "molahaza-dev-only";
}

type TokenCycle = { code: string; isDemo: boolean; pinHash: string | null };

function sign(c: TokenCycle, secret: string): string {
  const bind = c.isDemo ? "demo" : (c.pinHash ?? "");
  return createHmac("sha256", secret).update(`molahaza-patient-v1|${c.code}|${bind}`).digest("hex");
}

/** قيمة الكوكي: "الكود.التوقيع". دورة حقيقية بلا رقم سري لا تأخذ جلسة */
export function sessionToken(c: TokenCycle, secret: string = sessionSecret()): string | null {
  if (!c.isDemo && !c.pinHash) return null;
  return `${c.code}.${sign(c, secret)}`;
}

/** الكود من الكوكي (قبل التحقق) */
export function tokenCode(token: string | undefined): string | null {
  if (!token) return null;
  const i = token.lastIndexOf(".");
  if (i <= 0) return null;
  return token.slice(0, i).toUpperCase();
}

export function tokenMatches(token: string | undefined, c: TokenCycle, secret: string = sessionSecret()): boolean {
  const expected = sessionToken(c, secret);
  if (!token || !expected) return false;
  const a = createHmac("sha256", "cmp").update(token).digest();
  const b = createHmac("sha256", "cmp").update(expected).digest();
  return timingSafeEqual(a, b);
}
