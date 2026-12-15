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
import { measureVoice } from "@/lib/voice";
import { deleteAfterMeasure } from "@/lib/audioRetention";
import { deleteClip, purgeExpiredClips } from "@/lib/audioPurge";

// 60 ثانية: قياس الصوت بـ Gemini يجري بعد الرد على المريض، فلا يزيد انتظاره
export const maxDuration = 60;

// إدخال واحد ذكي: يقبل جملة (نص أو صوت) ويصنّفها إلى حركات مالية و/أو مهام و/أو ملاحظات.
// إن وُجد ANTHROPIC_API_KEY تُستخدم Claude، وإلا (أو عند أي فشل) يعمل المصنّف المحلي.

type PlanEntry = { kind: "task" | "note"; text: string; task: string | null; person: string | null; timing: string | null };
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
function planLocal(text: string): Plan {
  const { transaction, entry } = classify(text);
  const ctx = extractContext(text);
  const duplicate = !!transaction && !!entry && isCopyOf(entry.text, [transaction.note]);
  return {
    entries: entry && !duplicate ? [{ kind: entry.kind, text: entry.text, task: ctx.task, person: ctx.person, timing: ctx.timing }] : [],
    transactions: transaction
      ? [{ kind: transaction.kind, amount: transaction.amount, currency: null, category: transaction.category, note: transaction.note }]
      : [],
  };
}

/** الخطة من Claude: عناصر متعددة، والنص مصحّح */
function planFromAi(ai: AiResult): Plan {
  const entries: PlanEntry[] = [];
  const transactions: PlanTx[] = [];
  // نصوص الحركات والمهام: أي ملاحظة تكرّرها لا تُنشأ
  const anchors = ai.items.filter((i) => i.type !== "note").map((i) => i.text);
  for (const it of ai.items) {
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
  if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    const form = await req.formData();
    text = String(form.get("text") ?? "").trim();
    // النص الخام من Groq كما خرج من التفريغ، قبل تنقيح Claude (يُعاد للعرض فقط ولا يُخزَّن)
    const rawField = String(form.get("raw") ?? "").trim();
    raw = rawField ? rawField.slice(0, 2000) : null;
    source = form.get("source") === "voice" ? "voice" : "text";
    const f = form.get("audio");
    if (f instanceof File && f.size > 0) audio = f;
  } else {
    const body = await req.json().catch(() => ({}));
    text = String(body.text ?? "").trim();
    source = body.source === "voice" ? "voice" : "text";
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

  // Claude أولاً (يصحح النص ويفصل العناصر)، وإلا القواعد المحلية. لا يُعرض أي خطأ من الذكاء للمستخدم.
  // فحص العلامات يجري بالتوازي فلا يزيد وقت الانتظار
  const [call, markerCall] = await Promise.all([
    understandWithClaude(text),
    checkMarkers ? detectMarkers(markerText, prior) : Promise.resolve<MarkerCall | null>(null),
  ]);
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
  const plan = ai ? planFromAi(ai) : planLocal(text);
  const corrected = ai ? ai.corrected : text;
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
  }[] = [];

  // التسجيل الصوتي يحتاج ملاحظة يُربط بها: إن لم تكن هناك مهمة أو ملاحظة نُنشئ واحدة بالجملة المصحّحة
  if (audio && plan.entries.length === 0) {
    plan.entries.push({ kind: "note", text: corrected, task: null, person: null, timing: null });
  }

  const entryIds: string[] = [];
  for (const e of plan.entries) {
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
    });
  }

  if (audio && entryIds[0]) {
    const mime = (audio.type || "audio/webm").split(";")[0];
    const bytes = Buffer.from(await audio.arrayBuffer());
    await prisma.$transaction([
      prisma.audioClip.create({ data: { entryId: entryIds[0], mime, data: bytes } }),
      prisma.entry.update({ where: { id: entryIds[0] }, data: { audioMime: mime } }),
    ]);
    // قياس الوقفات والتردد وسرعة الكلام: Gemini يسمع التسجيل نفسه بعد الرد على المريض.
    // الكلمات تُعدّ من النص الخام كما قاله. أي فشل (حد الخطة المجانية مثلاً) لا يمس الملاحظة
    // بعد القياس يُحذف التسجيل نفسه ويبقى النص والأرقام. إن فشل القياس يبقى حتى ينجح زر إعادة القياس أو تمر 24 ساعة
    const entryId = entryIds[0];
    const clipAt = new Date();
    after(async () => {
      let measured = false;
      let problem: string | null = null;
      try {
        const v = await measureVoice(bytes, mime, markerText);
        if (v.usage && v.model) {
          await recordUsage({
            provider: "google",
            model: v.model,
            kind: "voice",
            inputTokens: v.usage.inputTokens,
            outputTokens: v.usage.outputTokens,
            costUsd: 0, // الخطة المجانية
          });
        }
        if (!v.measure) console.warn("[voice] not measured", v.problem);
        problem = v.problem;
        if (v.measure) {
          await prisma.voiceCheck.create({
            data: { cycleId: cycle.id, entryId, dayIndex: day, method: "gemini", model: v.model, ...v.measure },
          });
          measured = true;
        }
      } catch {
        console.warn("[voice] save failed");
      }
      try {
        if (deleteAfterMeasure(measured, problem)) await deleteClip(entryId, clipAt);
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
    });
    created.push({
      type: "transaction",
      id: row.id,
      label: `${t.kind === "expense" ? "Expense" : "Income"} ${t.amount}${t.currency ? ` ${t.currency}` : ""} (${t.category})`,
    });
  }

  return NextResponse.json({ ok: true, created, result: { text: corrected, rawTranscript: raw, items } });
}
