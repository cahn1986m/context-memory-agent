import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { cycleFromRequest } from "@/lib/session";
import { dayIndexOf } from "@/lib/cycle";
import { normalizeAr, uniqueTokens } from "@/lib/text";
import { t, parseLang } from "@/lib/i18n";
import { detectAsk, periodRange, moneyAnswer, txLine, tasksAnswer, openAnswer, topicOf, txMatches } from "@/lib/askIntent";
import { todayPlan, dayTally } from "@/lib/daycycle";
import { formatRemind } from "@/lib/remindTime";
import { loadLife, filesText } from "@/lib/lifeStore";
import { answerFromLife } from "@/lib/lifeAi";
import { localLifeAnswer, itemLine, kindLabel, agoText, type LifeItemLite } from "@/lib/life";
import { recordUsage } from "@/lib/usage";
import { claudeCostFor } from "@/lib/pricing";

// أسئلة متابعة: يبحث في ملاحظات المريض ويعيد ما يشبه سؤاله (عربي وإنجليزي)
export async function POST(req: NextRequest) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const question = String(body.question ?? "").trim().slice(0, 500);
  // الجواب بلغة المستخدم، وإن لم تُرسل اللغة فبحسب حروف السؤال
  const lang = body.lang ? parseLang(String(body.lang)) : /[\u0600-\u06FF]/.test(question) ? "ar" : "en";
  if (!question) return NextResponse.json({ error: "errAskEmpty" }, { status: 400 });

  const now = new Date();
  const intent = detectAsk(question);

  // أسئلة المصاريف: الجواب من سجل المصاريف نفسه، لا من مطابقة كلمات الملاحظات
  if (intent.kind === "money") {
    const { from, to } = periodRange(intent.period, now);
    const all = await prisma.transaction.findMany({
      where: {
        cycleId: cycle.id,
        kind: intent.income ? "income" : "expense",
        createdAt: { ...(from ? { gte: from } : {}), lt: to },
      },
      orderBy: { createdAt: "desc" },
      take: 500,
    });
    const topic = topicOf(question);
    const picked = topic ? all.filter((x) => txMatches(x, topic.key)) : all;
    let answer = moneyAnswer(lang, intent.period, intent.income, picked, topic?.show ?? null);
    let shown = picked;
    if (topic && !picked.length && all.length) {
      // ما في مصروف بهالاسم: نقول هيك ونعطي المجموع كله
      answer = `${answer} ${moneyAnswer(lang, intent.period, intent.income, all)}`;
      shown = all;
    }
    const items = shown.slice(0, 10).map((x) => ({
      id: x.id,
      type: "transaction" as const,
      dayIndex: x.dayIndex,
      text: txLine(x, lang),
      createdAt: x.createdAt.toISOString(),
    }));
    return NextResponse.json({ answer, items });
  }

  // أسئلة المهام: شو باقي اليوم، من المهام نفسها
  if (intent.kind === "tasks") {
    const tasks = await prisma.entry.findMany({
      where: { cycleId: cycle.id, kind: "task", dayIndex: { gte: 1 } },
      orderBy: { createdAt: "desc" },
      take: 300,
    });
    const plan = todayPlan(tasks, now);
    const tally = dayTally(tasks, now);
    const answer = tasksAnswer(lang, plan.length, tally.done);
    const items = plan.slice(0, 10).map((x) => ({
      id: x.id,
      type: "entry" as const,
      dayIndex: x.dayIndex,
      text: x.remindAt ? `${x.text} · ${formatRemind(x.remindAt, now, lang)}` : x.text,
      createdAt: x.createdAt.toISOString(),
    }));
    return NextResponse.json({ answer, items });
  }

  // "شو وعدت وما عملت؟": كل المهام المفتوحة، الأحدث أولاً، كل وحدة مرة
  if (intent.kind === "open") {
    const tasks = await prisma.entry.findMany({
      where: { cycleId: cycle.id, kind: "task", done: false, dayIndex: { gte: 1 } },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    const seen = new Set<string>();
    const open = tasks.filter((x) => {
      const k = x.text.trim().toLowerCase().replace(/[.!،,؟?]+$/u, "").replace(/\s+/g, " ");
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    const items = open.slice(0, 10).map((x) => ({
      id: x.id,
      type: "entry" as const,
      dayIndex: x.dayIndex,
      text: x.remindAt ? `${x.text} · ${formatRemind(x.remindAt, now, lang)}` : x.text,
      createdAt: x.createdAt.toISOString(),
    }));
    return NextResponse.json({ answer: openAnswer(lang, open.length), items });
  }

  // من حياتك: "بدي مقاول"، "شو آكل؟"، "مين الدكتورة يلي...": الجواب من ملفات الناس والأماكن
  const life = await loadLife(cycle.id, 120);
  if (life.length) {
    const toItems = (xs: LifeItemLite[]) =>
      xs.map((it) => ({
        id: it.id,
        type: "life" as const,
        dayIndex: 0,
        label: `${kindLabel(it.kind, lang)} · ${agoText(it.lastAt, now, lang)}`,
        text: itemLine(it, lang),
        createdAt: it.lastAt.toISOString(),
      }));
    const call = await answerFromLife(question, filesText(life, now), life.length, lang);
    if (call.usage) {
      await recordUsage({
        provider: "anthropic",
        model: call.model,
        kind: "lifeAsk",
        inputTokens: call.usage.inputTokens,
        outputTokens: call.usage.outputTokens,
        costUsd: claudeCostFor(call.model, call.usage.inputTokens, call.usage.outputTokens),
      });
    }
    if (call.result?.relevant && call.result.answer) {
      const used = call.result.files.map((n) => life[n - 1]).filter(Boolean);
      return NextResponse.json({ answer: call.result.answer, items: toItems(used), from: "life" });
    }
    if (!call.result) {
      // بلا Claude: جواب بالقواعد من الأدوار والتجارب
      const local = localLifeAnswer(question, life, lang);
      if (local) return NextResponse.json({ answer: local.answer, items: toItems(local.picked), from: "life" });
    }
  }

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
  const matches = picked.map((e) => ({
    id: e.id,
    type: "entry" as const,
    dayIndex: e.dayIndex,
    text: e.text,
    createdAt: e.createdAt.toISOString(),
  }));

  const answer = matches.length ? t(lang, "askFound") : t(lang, "askNone");

  return NextResponse.json({ answer, items: matches });
}
