import { NextRequest, NextResponse, after } from "next/server";
import { prisma } from "@/lib/db";
import { cycleFromRequest } from "@/lib/session";
import { dayIndexOf } from "@/lib/cycle";
import { extractContext } from "@/lib/context";
import { classify, categorize } from "@/lib/classify";
import { MAX_AUDIO_BYTES } from "@/lib/limits";
import { understandWithClaude, AI_MODEL, type AiResult } from "@/lib/ai";
import { claudeCost } from "@/lib/pricing";
import { recordUsage } from "@/lib/usage";
import { detectMarkers, MARKER_MODEL, MAX_PRIOR, type MarkerCall, type PriorSentence } from "@/lib/markers";
import { deleteAfterMeasure } from "@/lib/audioRetention";
import { purgeExpiredClips } from "@/lib/audioPurge";
import { parseRemindAt, remindFromClock, remindOnDay, formatRemind } from "@/lib/remindTime";
import { isPlannedPayment, itemPlanned, plannedTaskText, saysPaid } from "@/lib/plannedPay";
import { buildReply } from "@/lib/reply";
import { uaeDayStart } from "@/lib/day";
import { extractLife, LIFE_MODEL, type LifeExtract } from "@/lib/lifeAi";
import { loadLife, knownList, saveLifeDetailed, recallLines } from "@/lib/lifeStore";
import { keepSpoken, saysDone, matchDone } from "@/lib/keepWords";

export const maxDuration = 60;

// إدخال واحد ذكي: يقبل جملة (نص أو صوت) ويصنّفها إلى حركات مالية و/أو مهام و/أو ملاحظات.
// إن وُجد ANTHROPIC_API_KEY تُستخدم Claude، وإلا (أو عند أي فشل) يعمل المصنّف المحلي.

type PlanEntry = {
  kind: "task" | "note";
  text: string;
  task: string | null;
  person: string | null;
  timing: string | null;
  clock?: string | null;
  day?: string | null;
};
type PlanTx = { kind: "expense" | "income"; amount: number; currency: string | null; category: string; note: string };
type Plan = { entries: PlanEntry[]; transactions: PlanTx[] };

/** تطبيع للمقارنة: حروف صغيرة بلا علامات ترقيم ولا فراغات زائدة */
function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/[.,!?;:"'()\-–—،؛؟«»“”]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** الملاحظة مكررة إن كان نصها كله داخل حركة مالية أو مهمة، فلا تحمل معلومة مستقلة */
function isCopyOf(note: string, anchors: string[]): boolean {
  const n = norm(note);
  return !!n && anchors.some((a) => norm(a).includes(n));
}

/** الخطة المحلية (القواعد): حركة مالية واحدة كحد أقصى، وملاحظة/مهمة واحدة كحد أقصى */
function planLocal(text: string, lang: "ar" | "en"): Plan {
  const { transaction, entry } = classify(text);
  const ctx = extractContext(text);
  // دفعة قادمة ("بكرا بدي ادفع 300 كهربا"): مهمة بتذكير، مش مصروف اليوم
  if (transaction && transaction.kind === "expense" && isPlannedPayment(text)) {
    return {
      entries: [{ kind: "task", text: plannedTaskText(text, transaction.amount, null, lang), task: ctx.task, person: ctx.person, timing: ctx.timing }],
      transactions: [],
    };
  }
  const duplicate = !!transaction && !!entry && isCopyOf(entry.text, [transaction.note]);
  return {
    entries: entry && !duplicate ? [{ kind: entry.kind, text: entry.text, task: ctx.task, person: ctx.person, timing: ctx.timing }] : [],
    transactions: transaction
      ? [{ kind: transaction.kind, amount: transaction.amount, currency: null, category: transaction.category, note: transaction.note }]
      : [],
  };
}

/**
 * الخطة من Claude: عناصر متعددة. كل نص بينحفظ بكلام المستخدم: إذا الذكاء ترجم أو حوّل للفصحى
 * أو للغايب، منرجع لكلام المستخدم كما قاله (original). وإذا الجملة كلها ملاحظات، بتنحفظ ملاحظة وحدة متل ما انقالت.
 */
function planFromAi(raw: AiResult, lang: "ar" | "en", original: string): Plan {
  const entries: PlanEntry[] = [];
  const transactions: PlanTx[] = [];
  const notesOnly = raw.items.length > 0 && raw.items.every((i) => i.type === "note");
  const items = notesOnly
    ? [{ ...raw.items[0], text: original }]
    : raw.items.map((i) => ({ ...i, text: keepSpoken(i.text, original) }));
  const ai: AiResult = { ...raw, corrected: keepSpoken(raw.corrected, original), items };
  // نصوص الحركات والمهام: أي ملاحظة تكرّرها لا تُنشأ
  const anchors = ai.items.filter((i) => i.type !== "note").map((i) => i.text);
  for (const it of ai.items) {
    // دفعة قادمة ("بكرا بدي ادفع الإيجار 2000"): مهمة بتذكير بيومها والمبلغ بنصها، وما بتنحسب مصروف إلا لما يقول "دفعت"
    // "عبيت بنزين 85" بنفس الملاحظة مع "بدي ادفع للمصلح 140": يلي صار مصروف، ويلي لقدّام مهمة
    if (it.type === "expense" && it.amount !== null && itemPlanned(it.text, ai.corrected)) {
      const ctx = extractContext(it.text);
      entries.push({
        kind: "task",
        text: plannedTaskText(it.text, it.amount, it.currency, lang),
        task: ctx.task,
        person: it.person ?? ctx.person,
        timing: it.timing ?? ctx.timing,
        clock: it.clock,
        day: it.day,
      });
      continue;
    }
    if ((it.type === "expense" || it.type === "income") && it.amount !== null) {
      transactions.push({
        kind: it.type,
        amount: it.amount,
        currency: it.currency,
        category: it.category ?? categorize(it.text),
        note: it.text,
      });
    } else if (it.type === "task" || (it.type === "note" && !isCopyOf(it.text, anchors))) {
      const ctx = extractContext(it.text);
      entries.push({
        kind: it.type,
        text: it.text,
        task: ctx.task,
        person: it.person ?? ctx.person,
        timing: it.timing ?? ctx.timing,
        clock: it.clock,
        day: it.day,
      });
    }
  }
  return { entries, transactions };
}

export async function POST(req: NextRequest) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  if (cycle.status !== "active") return NextResponse.json({ error: "errCycleClosed" }, { status: 403 });

  let text = "";
  let raw: string | null = null;
  let source: "voice" | "text" = "text";
  let audio: File | null = null;
  // قياس الصوت المحسوب وقت التفريغ (من توقيت كلمات ElevenLabs)، أو "fewWords" إن كان الكلام أقصر من أن يُقاس
  let voiceId: string | null = null;
  let voiceShort = false;
  // لغة الرد الفوري، وهل الجملة جواب "شو خطتك لبكرا؟"
  let lang: "ar" | "en" = "en";
  let forTomorrow = false;
  if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    const form = await req.formData();
    text = String(form.get("text") ?? "").trim();
    // النص الخام من ElevenLabs كما خرج من التفريغ، قبل تنقيح Claude (يُعاد للعرض فقط ولا يُخزَّن)
    const rawField = String(form.get("raw") ?? "").trim();
    raw = rawField ? rawField.slice(0, 2000) : null;
    source = form.get("source") === "voice" ? "voice" : "text";
    const vid = String(form.get("voiceId") ?? "").trim();
    voiceId = /^[a-z0-9]{10,40}$/i.test(vid) ? vid : null;
    voiceShort = form.get("voice") === "fewWords";
    lang = form.get("lang") === "ar" ? "ar" : "en";
    forTomorrow = form.get("plan") === "tomorrow";
    const f = form.get("audio");
    if (f instanceof File && f.size > 0) audio = f;
  } else {
    const body = await req.json().catch(() => ({}));
    text = String(body.text ?? "").trim();
    source = body.source === "voice" ? "voice" : "text";
    lang = body.lang === "ar" ? "ar" : "en";
    forTomorrow = body.plan === "tomorrow";
  }

  if (audio && audio.size > MAX_AUDIO_BYTES) return NextResponse.json({ error: "errAudioLong" }, { status: 413 });
  if (!text && audio) text = "Voice note";
  if (text.length < 2) return NextResponse.json({ error: "errSentenceShort" }, { status: 400 });
  if (text.length > 2000) return NextResponse.json({ error: "errTextLong" }, { status: 400 });

  const day = dayIndexOf(cycle.startedAt);

  // علامات الذاكرة تُقرأ من كلام المريض كما قاله (النص الخام قبل التنقيح إن وُجد)،
  // مع جمله هو من آخر 3 أيام حتى يُكشف التكرار. لا تُعرض للمريض.
  const markerText = (raw ?? text).trim();
  const checkMarkers = markerText.length >= 2 && markerText !== "Voice note";
  let prior: PriorSentence[] = [];
  if (checkMarkers) {
    const recent = await prisma.entry.findMany({
      where: { cycleId: cycle.id, dayIndex: { gte: day - 2 } },
      orderBy: { createdAt: "desc" },
      take: MAX_PRIOR,
      select: { text: true, dayIndex: true },
    });
    prior = recent.reverse().map((e) => ({ text: e.text, daysAgo: day - e.dayIndex }));
  }

  // الملفات المعروفة (ناس وأماكن): حتى نعرف إذا الجملة بتذكر حدا منعرفه، ونطلّع سطر التذكير
  const known = checkMarkers ? await loadLife(cycle.id, 60) : [];

  // Claude أولاً (يصحح النص ويفصل العناصر)، وإلا القواعد المحلية. لا يُعرض أي خطأ من الذكاء للمستخدم.
  // فحص العلامات وطلعة الناس والأماكن بيجروا بالتوازي فما بيزيدوا وقت الانتظار
  const [call, markerCall, lifeCall] = await Promise.all([
    understandWithClaude(text, { forTomorrow }),
    checkMarkers ? detectMarkers(markerText, prior) : Promise.resolve<MarkerCall | null>(null),
    checkMarkers ? extractLife(text, knownList(known)) : Promise.resolve({ result: null, usage: null }),
  ]);
  if (lifeCall.usage) {
    await recordUsage({
      provider: "anthropic",
      model: LIFE_MODEL,
      kind: "life",
      inputTokens: lifeCall.usage.inputTokens,
      outputTokens: lifeCall.usage.outputTokens,
      costUsd: claudeCost(lifeCall.usage.inputTokens, lifeCall.usage.outputTokens),
    });
  }
  const life: LifeExtract | null = lifeCall.result;
  if (markerCall?.usage) {
    await recordUsage({
      provider: "anthropic",
      model: MARKER_MODEL,
      kind: "markers",
      inputTokens: markerCall.usage.inputTokens,
      outputTokens: markerCall.usage.outputTokens,
      costUsd: claudeCost(markerCall.usage.inputTokens, markerCall.usage.outputTokens),
    });
  }
  const ai: AiResult | null = call.result;
  if (call.usage) {
    await recordUsage({
      provider: "anthropic",
      model: AI_MODEL,
      kind: "classify",
      inputTokens: call.usage.inputTokens,
      outputTokens: call.usage.outputTokens,
      costUsd: claudeCost(call.usage.inputTokens, call.usage.outputTokens),
    });
  }
  const plan = ai ? planFromAi(ai, lang, text) : planLocal(text, lang);
  // النص المعروض والمحفوظ: كلام المستخدم، إلا إذا التصحيح بنفس لغته وبنفس كلماته
  const corrected = ai ? keepSpoken(ai.corrected, text) : text;
  const created: { type: "transaction" | "entry"; id: string; label: string }[] = [];
  // تفاصيل ما حُفظ لعرضها في بطاقة النتيجة
  const items: {
    id: string;
    type: "transaction" | "entry";
    kind: string;
    text: string | null;
    amount: number | null;
    currency: string | null;
    category: string | null;
    person: string | null;
    timing: string | null;
    /** وقت تذكير المهمة (ISO)، أو null */
    remindAt: string | null;
  }[] = [];

  // التسجيل الصوتي يحتاج ملاحظة يُربط بها: إن لم تكن هناك مهمة أو ملاحظة نُنشئ واحدة بالجملة المصحّحة
  if (audio && plan.entries.length === 0) {
    plan.entries.push({ kind: "note", text: corrected, task: null, person: null, timing: null });
  }

  const entryIds: string[] = [];
  const now = new Date();
  const replyTasks: { text: string; when: string | null }[] = [];
  const opts = { defaultTomorrow: forTomorrow };
  for (const e of plan.entries) {
    // وقت تذكير المهمة إن ذكره المستخدم ("ذكّرني الساعة 9" أو "الساعة اثني عشر الظهر"): يصل إشعاراً على الهاتف بوقته.
    // أولاً القواعد المحلية، ثم الساعة كما فهمها Claude من الكلام
    const at =
      e.kind === "task"
        ? parseRemindAt(e.text, now, opts) ??
          parseRemindAt(e.timing, now, opts) ??
          remindFromClock(e.clock, e.day, now, opts) ??
          // "بكرا" بلا ساعة: تذكير 10 الصبح بذاك اليوم، فما تطلع بخطة اليوم
          remindOnDay(e.text, now) ??
          remindOnDay(e.timing, now)
        : null;
    const remindAt = at && at.getTime() > now.getTime() ? at : null;
    if (e.kind === "task") replyTasks.push({ text: e.text, when: remindAt ? formatRemind(remindAt, now, lang) : null });
    const row = await prisma.entry.create({
      data: {
        cycleId: cycle.id,
        dayIndex: day,
        text: e.text,
        source,
        kind: e.kind,
        task: e.task,
        person: e.person,
        timing: e.timing,
        remindAt,
      },
    });
    entryIds.push(row.id);
    created.push({ type: "entry", id: row.id, label: e.kind === "task" ? "Task" : "Note" });
    items.push({
      id: row.id,
      type: "entry",
      kind: e.kind,
      text: e.text,
      amount: null,
      currency: null,
      category: null,
      person: e.person,
      timing: e.timing,
      remindAt: remindAt ? remindAt.toISOString() : null,
    });
  }

  if (audio && entryIds[0]) {
    // قياس الصوت جرى وقت التفريغ من توقيت الكلمات: هنا يُربط بالملاحظة فقط (لنفس المستخدم، وقياس غير مربوط بعد).
    // بعد الربط لا يُخزَّن التسجيل نفسه أبداً: يبقى النص والأرقام. بلا قياس يُخزَّن مؤقتاً حتى يقيسه
    // زر إعادة القياس أو تمر 24 ساعة
    const entryId = entryIds[0];
    let measured = false;
    if (voiceId) {
      try {
        const linked = await prisma.voiceCheck.updateMany({
          where: { id: voiceId, cycleId: cycle.id, entryId: null, method: "scribe" },
          data: { entryId, dayIndex: day },
        });
        measured = linked.count === 1;
      } catch {
        console.warn("[voice] link failed");
      }
    }
    if (!deleteAfterMeasure(measured, voiceShort ? "fewWords" : null)) {
      const mime = (audio.type || "audio/webm").split(";")[0];
      const bytes = Buffer.from(await audio.arrayBuffer());
      await prisma.$transaction([
        prisma.audioClip.create({ data: { entryId, mime, data: bytes } }),
        prisma.entry.update({ where: { id: entryId }, data: { audioMime: mime } }),
      ]);
    }
    after(async () => {
      try {
        await purgeExpiredClips();
      } catch {
        console.warn("[audio] delete failed");
      }
    });
  }

  // صف فحص لكل جملة (حتى بلا علامات) ليكون عدد الجمل المفحوصة هو المقام. فشل الحفظ لا يعطّل المريض
  if (markerCall) {
    try {
      await prisma.speechCheck.create({
        data: {
          cycleId: cycle.id,
          entryId: entryIds[0] ?? null,
          dayIndex: day,
          source,
          method: markerCall.method,
          markers: markerCall.markers,
          mood: life?.mood ?? null,
        },
      });
    } catch {
      // تجاهل
    }
  }

  for (const t of plan.transactions) {
    const row = await prisma.transaction.create({
      data: {
        cycleId: cycle.id,
        dayIndex: day,
        kind: t.kind,
        amount: t.amount,
        currency: t.currency,
        category: t.category,
        note: t.note,
        // المصروف مربوط بملاحظته الأولى (إن وُجدت)
        entryId: entryIds[0] ?? null,
      },
    });
    items.push({
      id: row.id,
      type: "transaction",
      kind: t.kind,
      text: t.note,
      amount: t.amount,
      currency: t.currency,
      category: t.category,
      person: null,
      timing: null,
      remindAt: null,
    });
    created.push({
      type: "transaction",
      id: row.id,
      label: `${t.kind === "expense" ? "Expense" : "Income"} ${t.amount}${t.currency ? ` ${t.currency}` : ""} (${t.category})`,
    });
  }

  // "خلصت ...": منعلّم المهمة المفتوحة المقصودة. إذا ما وضحت أي وحدة، ما منخمّن ومنقلّه شو لسا مفتوح
  const donePhrases = ai ? ai.done : saysDone(text) ? [text] : [];
  const doneTexts: string[] = [];
  let openLeft: string[] | null = null;
  let openLeftItems: { id: string; text: string }[] | null = null;
  if (donePhrases.length) {
    try {
      const open = await prisma.entry.findMany({
        where: { cycleId: cycle.id, kind: "task", done: false, id: { notIn: entryIds } },
        orderBy: { createdAt: "desc" },
        take: 60,
        select: { id: true, text: true },
      });
      const m = matchDone(donePhrases, open);
      if (m.ids.length) {
        await prisma.entry.updateMany({ where: { id: { in: m.ids }, cycleId: cycle.id }, data: { done: true } });
        for (const id of m.ids) {
          const t = open.find((o) => o.id === id);
          if (t) doneTexts.push(t.text);
        }
      }
      if (m.unclear) {
        openLeftItems = open.filter((o) => !m.ids.includes(o.id)).slice(0, 3);
        openLeft = openLeftItems.map((o) => o.text);
      }
    } catch {
      console.warn("[done] match failed");
    }
  }

  // "دفعت للمصلح 140": الدفعة المخطط لها (مهمة مفتوحة) بتتسكّر لحالها، والرد بيقول هيك
  const paidExpenses = plan.transactions.filter((t) => t.kind === "expense" && saysPaid(t.note));
  if (paidExpenses.length) {
    try {
      const openPay = (
        await prisma.entry.findMany({
          where: { cycleId: cycle.id, kind: "task", done: false, id: { notIn: entryIds } },
          orderBy: { createdAt: "desc" },
          take: 60,
          select: { id: true, text: true },
        })
      ).filter((o) => isPlannedPayment(o.text));
      const closed: string[] = [];
      for (const t of paidExpenses) {
        const m = matchDone([t.note], openPay.filter((o) => !closed.includes(o.id)));
        if (!m.ids.length) continue;
        await prisma.entry.updateMany({ where: { id: { in: m.ids }, cycleId: cycle.id }, data: { done: true } });
        for (const id of m.ids) {
          closed.push(id);
          const o = openPay.find((x) => x.id === id);
          if (o && !doneTexts.includes(o.text)) doneTexts.push(o.text);
        }
      }
    } catch {
      console.warn("[paid] match failed");
    }
  }

  // الذاكرة التانية: سطر التذكير من التجارب السابقة (قبل الحفظ)، ثم حفظ الناس والأماكن الجديدة
  const recall = recallLines(`${corrected} ${raw ?? ""}`, known, life, lang, now);
  const touched = await saveLifeDetailed(cycle.id, entryIds[0] ?? null, day, life, known);
  const lifeNames = (life?.items ?? []).map((f) => (f.known ? known[f.known - 1]?.name ?? f.name : f.name)).slice(0, 4);

  // الرد الفوري: شو انحفظ، ومتى التذكير، وكم صرف اليوم (بالدرهم، من بداية يوم الإمارات)
  let todaySpendAed = 0;
  try {
    const spent = await prisma.transaction.aggregate({
      where: {
        cycleId: cycle.id,
        kind: "expense",
        createdAt: { gte: uaeDayStart(now) },
        OR: [{ currency: null }, { currency: "AED" }],
      },
      _sum: { amount: true },
    });
    todaySpendAed = spent._sum.amount ?? 0;
  } catch {
    // الرد بلا مجموع
  }
  const reply = buildReply({
    lang,
    forTomorrow,
    tasks: replyTasks,
    notes: plan.entries.filter((e) => e.kind === "note").length,
    expenses: plan.transactions.filter((t) => t.kind === "expense"),
    incomes: plan.transactions.filter((t) => t.kind === "income"),
    todaySpendAed,
    recall,
    done: doneTexts,
    openLeft,
  });

  return NextResponse.json({
    ok: true,
    created,
    reply,
    result: {
      text: corrected,
      rawTranscript: raw,
      items,
      life: touched.length ? lifeNames : [],
      done: doneTexts,
      // للواجهة: نفس المعلومات بشكل منظّم (الرد النصي بيضل متل ما هو)
      recall,
      openLeft: openLeftItems,
      lifeItems: touched,
    },
  });
}
