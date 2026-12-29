// ربط اختياري بـ Anthropic Claude: تصحيح النص وتصنيف الجملة إلى عناصر متعددة.
// إن غاب ANTHROPIC_API_KEY أو فشل الطلب لأي سبب، تُرجع الدالة null ويعمل المصنّف المحلي بصمت.
// لا تُرسل إلى النموذج إلا نص الجملة نفسها: بلا رمز الدورة، ولا اسم، ولا تاريخ، ولا تسجيل صوتي.

export const AI_MODEL = "claude-haiku-4-5-20251001";
const API_URL = "https://api.anthropic.com/v1/messages";
const API_VERSION = "2023-06-01";
const TIMEOUT_MS = 8000;
const TOOL_NAME = "record_items";

const TYPES = ["expense", "income", "task", "note"] as const;
const CATEGORIES = ["food", "transport", "bills", "health", "shopping", "other"] as const;

export type AiItem = {
  type: (typeof TYPES)[number];
  text: string;
  amount: number | null;
  currency: string | null;
  category: string | null;
  person: string | null;
  timing: string | null;
  /** وقت التذكير بساعة 24 ("12:00") إن ذُكرت ساعة */
  clock: string | null;
  /** "today" أو "tomorrow" إن ذُكر اليوم صراحة */
  day: "today" | "tomorrow" | null;
};
export type AiResult = { corrected: string; items: AiItem[]; done: string[] };

const SYSTEM_PROMPT = `You process one short daily-log sentence that a user typed or dictated.
The sentence may be Arabic, English, or a mix. Speech recognition may have mis-heard words, so:
- The input may be a raw speech-to-text transcript. Remove filler words and fix obvious recognition errors only where you are confident. Keep the user's language and meaning. Never add facts or details that are not in the sentence.
- Keep the user's own words, dialect and first person. Copy each item's text from the sentence word for word (you may only drop filler words like "يعني", "اه", "um"). Do not fix grammar, do not rephrase, do not turn spoken Syrian/Levantine into formal Arabic ("ما رح سافر" stays "ما رح سافر", never "لن يسافر" or "لن أسافر"), never write in third person, and never translate: an Arabic sentence stays Arabic, an English one stays English. "corrected" is the same sentence with only clear recognition errors fixed.
- When the user says they already finished something ("خلصت الغسيل", "عملت التلفون للمورد", "I finished the report"), put what they finished in "done", in their words ("الغسيل"). If they only give a count ("خلصت مهمتين"), put the whole phrase. Do not create a task for something already finished.
- Split the sentence into every item it contains. Do not repeat the same words as both a money item and a note.
- A sentence that only states a money movement (e.g. "bought coffee for 25 AED") gives one expense or income item and NO note.
- A sentence that only asks for something to do or a reminder (e.g. "remind me at 10", "call the supplier tomorrow") gives one task item and NO note.
- Create a note only for a general idea or fact, or for extra context that stands apart from the money movement or task.
- For a reminder or appointment, use a task, put the time in "timing", and keep the time in the task text too.
- When a clock time is stated, also give it in "clock" as 24-hour HH:MM, whether it was said in digits or in words (e.g. "الساعة اثني عشر الظهر" or "الثانية عشرة ظهراً" -> "12:00", "الساعة تسعة بالليل" -> "21:00", "half past eight in the morning" -> "08:30"). If morning or evening is not said, pick the more likely one for the activity; a bare hour from 1 to 6 means the afternoon ("الساعة 3" -> "15:00"), and only "بالليل"/"الفجر" with such an hour means night. Set "day" to "today" or "tomorrow" only if the sentence says so. Never invent a time.
- "expense" or "income": a money movement. Give the amount as a plain number. Give the ISO 4217 currency code (AED, SAR, USD...) only if the sentence names or clearly implies it. Pick a category: food, transport, bills, health, shopping, or other.
- A payment or purchase that has not happened yet (e.g. "بكرا بدي ادفع الإيجار 2000", "لازم ادفع فاتورة الكهربا 300", "عليّ قسط 500", "رح اشتري غسالة", "I need to pay rent tomorrow") is a "task", NOT an expense: keep the amount and currency in the task text, put the day in "timing"/"day". Use "expense" only when the money was already spent or paid (past tense: "دفعت", "صرفت", "اشتريت", "شريت", "عبيت بنزين", "شحنت رصيد", "تغدينا بـ", "paid", "spent", "filled up"). One voice note can hold both: "عبيت بنزين 85 وبدي ادفع للمصلح 140 بس يجي" gives one expense (85, transport) and one task (pay the mechanic 140). Judge each item by its own verb. Fuel is "transport"; phone credit ("رصيد") is "bills".
- A wish to try or visit something some day ("بدي جرّب هالمطعم", "I want to try it", "would love to go there") is a "note", NOT a task, unless the user gives a day or time for it.
- "task": something the user still needs to do, including reminders. "note": a general idea or fact that is not a money movement or a task.
- Never invent an amount. If the sentence has no amount, do not create an expense or income item.
- Use the record_items tool for the answer. Do not reply in plain text.`;

const TOOL = {
  name: TOOL_NAME,
  description: "Record the corrected sentence and every item it contains.",
  input_schema: {
    type: "object",
    properties: {
      corrected: { type: "string", description: "The whole sentence with recognition and spelling errors fixed." },
      items: {
        type: "array",
        maxItems: 10,
        items: {
          type: "object",
          properties: {
            type: { type: "string", enum: [...TYPES] },
            text: { type: "string", description: "This item's own text, copied from the user's words." },
            amount: { type: "number", description: "Money amount. Only for expense or income." },
            currency: { type: "string", description: "ISO 4217 code, only if stated or clearly implied." },
            category: { type: "string", enum: [...CATEGORIES] },
            person: { type: "string", description: "A person or company named in this item, if any." },
            timing: { type: "string", description: "When, if stated (e.g. tomorrow, 2pm)." },
            clock: { type: "string", description: "Stated clock time as 24-hour HH:MM, e.g. 12:00 or 21:30." },
            day: { type: "string", enum: ["today", "tomorrow"], description: "Only if the sentence says today or tomorrow." },
          },
          required: ["type", "text"],
        },
      },
      done: {
        type: "array",
        maxItems: 5,
        items: { type: "string" },
        description: "Things the user says they already finished, in their words. Empty if none.",
      },
    },
    required: ["corrected", "items"],
  },
};

/** مفتاح API إن وُجد وكان غير فارغ */
export function claudeKey(): string | null {
  const k = process.env.ANTHROPIC_API_KEY?.trim();
  return k ? k : null;
}

/**
 * يرسل الجملة إلى Claude ويعيد العناصر المصحّحة. يعيد null عند أي خلل (لا مفتاح، أو مهلة، أو رد غير صالح).
 * لا يسجّل النص ولا الرد في السجلات، ولا يعرض الخطأ للمستخدم.
 */
/** النتيجة مع الاستهلاك. usage يُسجَّل حتى لو رُفضت النتيجة، لأن الطلب فُوتّر */
export type AiCall = { result: AiResult | null; usage: { inputTokens: number; outputTokens: number } | null };

/** forTomorrow: الجملة جواب سؤال المسا "شو خطتك لبكرا؟" */
export async function understandWithClaude(text: string, opts: { forTomorrow?: boolean } = {}): Promise<AiCall> {
  const key = claudeKey();
  if (!key) return { result: null, usage: null };
  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": key,
        "anthropic-version": API_VERSION,
      },
      body: JSON.stringify({
        model: AI_MODEL,
        max_tokens: 1024,
        system: opts.forTomorrow
          ? `${SYSTEM_PROMPT}\n- Context: the user is answering the question "What is your plan for tomorrow?". Things they say they will do are tasks for tomorrow; set "day" to "tomorrow" unless they say today or tonight.`
          : SYSTEM_PROMPT,
        tools: [TOOL],
        tool_choice: { type: "tool", name: TOOL_NAME },
        messages: [{ role: "user", content: text }],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) return { result: null, usage: null };
    const data = (await res.json()) as {
      content?: { type?: string; name?: string; input?: unknown }[];
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const block = (data.content ?? []).find((b) => b?.type === "tool_use" && b?.name === TOOL_NAME);
    const usage = data.usage
      ? { inputTokens: data.usage.input_tokens ?? 0, outputTokens: data.usage.output_tokens ?? 0 }
      : null;
    return { result: sanitize(block?.input), usage };
  } catch {
    return { result: null, usage: null };
  }
}

function clean(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const s = v.replace(/\s+/g, " ").trim().slice(0, max);
  return s || null;
}

/** تحقق صارم من شكل الرد: أي عنصر غير صالح يُتجاهل، والمبلغ يجب أن يكون رقماً موجباً معقولاً */
export function sanitize(input: unknown): AiResult | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  const raw = Array.isArray(o.items) ? o.items.slice(0, 10) : [];
  const items: AiItem[] = [];

  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const it = r as Record<string, unknown>;
    if (!TYPES.includes(it.type as (typeof TYPES)[number])) continue;
    const type = it.type as AiItem["type"];
    const text = clean(it.text, 500);
    if (!text) continue;

    let amount: number | null = null;
    if (type === "expense" || type === "income") {
      if (typeof it.amount !== "number" || !Number.isFinite(it.amount) || it.amount <= 0 || it.amount > 1e9) continue;
      amount = Math.round(it.amount * 100) / 100;
    }
    const currency = clean(it.currency, 5)?.toUpperCase() ?? null;

    items.push({
      type,
      text,
      amount,
      currency: currency && /^[A-Z]{3}$/.test(currency) ? currency : null,
      category: CATEGORIES.includes(it.category as (typeof CATEGORIES)[number]) ? (it.category as string) : null,
      person: clean(it.person, 80),
      timing: clean(it.timing, 80),
      clock: typeof it.clock === "string" && /^\d{1,2}:\d{2}$/.test(it.clock.trim()) ? it.clock.trim() : null,
      day: it.day === "today" || it.day === "tomorrow" ? it.day : null,
    });
  }

  const done = Array.isArray(o.done)
    ? o.done.map((d) => clean(d, 120)).filter((d): d is string => !!d).slice(0, 5)
    : [];
  if (!items.length && !done.length) return null;
  const corrected = clean(o.corrected, 2000) ?? items.map((i) => i.text).join(" ");
  return { corrected, items, done };
}
