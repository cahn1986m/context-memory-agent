import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { cycleFromRequest } from "@/lib/session";
import { dayIndexOf } from "@/lib/cycle";
import { normalizeAr, uniqueTokens } from "@/lib/text";
import { t, parseLang } from "@/lib/i18n";

// أسئلة متابعة: يبحث في ملاحظات المريض ويعيد ما يشبه سؤاله (عربي وإنجليزي)
export async function POST(req: NextRequest) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const question = String(body.question ?? "").trim().slice(0, 500);
  // الجواب بلغة المستخدم، وإن لم تُرسل اللغة فبحسب حروف السؤال
  const lang = body.lang ? parseLang(String(body.lang)) : /[\u0600-\u06FF]/.test(question) ? "ar" : "en";
  if (!question) return NextResponse.json({ error: "errAskEmpty" }, { status: 400 });

  const q = normalizeAr(question);
  const day = dayIndexOf(cycle.startedAt);
  const wantDay = /\btoday\b|اليوم/.test(q) ? day : /\byesterday\b|امس/.test(q) ? day - 1 : null;

  const entries = await prisma.entry.findMany({
    where: { cycleId: cycle.id, ...(wantDay !== null ? { dayIndex: wantDay } : {}) },
    orderBy: { createdAt: "desc" },
    take: 300,
  });

  const qTokens = new Set(uniqueTokens(question));
  const byOverlap = entries
    .map((e) => ({ e, s: uniqueTokens(e.text).filter((t) => qTokens.has(t)).length }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || b.e.createdAt.getTime() - a.e.createdAt.getTime())
    .slice(0, 3)
    .map((x) => x.e);
  // إذا لم تتطابق الكلمات لكن السؤال عن يوم محدد ("ماذا فعلت اليوم؟") نعرض ملاحظات ذلك اليوم
  const picked = byOverlap.length || wantDay === null ? byOverlap : entries.slice(0, 5);
  const matches = picked.map((e) => ({ dayIndex: e.dayIndex, text: e.text, createdAt: e.createdAt.toISOString() }));

  const answer = matches.length ? t(lang, "askFound") : t(lang, "askNone");

  return NextResponse.json({ answer, items: matches });
}
