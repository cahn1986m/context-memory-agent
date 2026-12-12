import { randomBytes } from "crypto";

export const DAY_MS = 24 * 60 * 60 * 1000;
export const CYCLE_DAYS = 30;

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // بدون حروف ملتبسة مثل O/0 و I/1

/** كود متابعة بالشكل CM-XXXX-XXXX */
export function newCode(): string {
  const bytes = randomBytes(8);
  let s = "";
  for (const b of bytes) s += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return `CM-${s.slice(0, 4)}-${s.slice(4, 8)}`;
}

/** رقم اليوم داخل الدورة (1 إلى 30) */
export function dayIndexOf(startedAt: Date, now: Date = new Date()): number {
  const elapsed = Math.floor((now.getTime() - startedAt.getTime()) / DAY_MS);
  return Math.min(CYCLE_DAYS, Math.max(1, elapsed + 1));
}

export function daysLeft(endsAt: Date, now: Date = new Date()): number {
  return Math.max(0, Math.ceil((endsAt.getTime() - now.getTime()) / DAY_MS));
}
