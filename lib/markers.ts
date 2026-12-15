// علامات الذاكرة في كلام المريض نفسه: تكرار القصة أو السؤال، وكلمات بديلة عن اسم الشيء،
// ولخبطة اليوم أو التاريخ، وجملة مقطوعة. هذه إشارات وصفية فقط، وليست تشخيصاً.
//
// Claude يقرأ الجملة الجديدة (النص الخام قبل التنقيح إن وُجد) مع جمل المريض نفسه من آخر 3 أيام،
// لأن التكرار لا يُكتشف من جملة واحدة. لا يُرسل رمز الدورة ولا اسم ولا صوت. يُرسل تاريخ اليوم فقط
// (بلا هوية) لأن لخبطة التاريخ لا تُكتشف بدونه.
// إن غاب المفتاح أو فشل الطلب، تعمل قواعد محلية بسيطة (أضعف، وتُعلَّم بأنها قواعد).
// هذا الملف بلا أي import حتى يمكن اختباره مباشرة بـ node --test.

export const MARKER_KINDS = ["repeat", "wordFinding", "timeConfusion", "trailing"] as const;
export type MarkerKind = (typeof MARKER_KINDS)[number];
/** للتكرار: الجملة السابقة التي أعادها (مقتطف قصير بلا أرقام) وعمرها بالأيام وقت التسجيل */
export type EarlierTelling = { quote: string; daysAgo: number };
export type Marker = { kind: MarkerKind; quote: string; earlier?: EarlierTelling };
export type MarkerMethod = "claude" | "rules";

/** جملة سابقة للمريض نفسه، مع عمرها بالأيام (0 = اليوم) */
export type PriorSentence = { text: string; daysAgo: number };

export const MARKER_MODEL = "claude-haiku-4-5-20251001";
const API_URL = "https://api.anthropic.com/v1/messages";
const API_VERSION = "2023-06-01";
const TIMEOUT_MS = 8000;
const TOOL_NAME = "record_memory_markers";
export const MAX_PRIOR = 30;
const MAX_QUOTE = 80;

export const MARKER_PROMPT = `You look for memory-related speech markers in ONE new sentence that a person said or typed into a daily log.
The sentence may be Arabic (any dialect, e.g. Levantine, Gulf, Egyptian), English, or a mix. It may be a raw speech-to-text transcript with fillers kept on purpose.
You also get the person's own earlier sentences from the last few days, and today's real date and time, as context.

Report a marker ONLY for the NEW sentence, and only when it is clearly present. Most sentences have no marker: then return an empty list.

Marker kinds:
- "repeat": the new sentence tells the same story or news, or asks the same question, as one of the earlier sentences, as if it were new (no "as I said", "again", "مثل ما قلت"). Routine logs that naturally recur (daily tasks, taking medicine, coffee, a recurring bill, the same reminder set again) are NOT repeats.
- "wordFinding": the person cannot find a word: a vague placeholder instead of a specific name ("هداك الشي", "الشغلة هي", "الغرض هداك", "اللي بتعرفه", "شو اسمه", "شو بيسموه", "the thing", "thingy", "what's it called", "you know, that one"), describing an object's use instead of naming it ("the thing you open the door with"), or saying they forgot a common word. A pronoun that refers to something already named is NOT a marker.
- "timeConfusion": the stated day, date, month or time of day conflicts with today's real date and time given below, or the person is unsure what day/date/time it is, or treats a past event as still coming (or the reverse) in a way that conflicts with the earlier sentences. Normal planning ("tomorrow", "next Monday") is NOT a marker.
- "trailing": the sentence breaks off or abandons its thought ("كنت بدي... شو كنت بدي قول", "رحت عند... خلص مش مهم", "I went to the... never mind", "I forgot what I was saying").

For each marker give "quote": the exact words from the NEW sentence that show it (copy them character for character, at most 12 words). For "repeat", also give "earlier": the number of the earlier sentence that it repeats, as numbered in the list. Never quote the earlier sentences. Never diagnose. Use the ${TOOL_NAME} tool. Do not reply in plain text.`;

const TOOL = {
  name: TOOL_NAME,
  description: "Record the memory-related speech markers found in the new sentence (often none).",
  input_schema: {
    type: "object",
    properties: {
      markers: {
        type: "array",
        maxItems: 4,
        items: {
          type: "object",
          properties: {
            kind: { type: "string", enum: [...MARKER_KINDS] },
            quote: { type: "string", description: "Exact words copied from the new sentence." },
            earlier: {
              type: "integer",
              description: "For repeat only: the number of the earlier sentence that the new sentence repeats.",
            },
          },
          required: ["kind", "quote"],
        },
      },
    },
    required: ["markers"],
  },
};

/** مفتاح API إن وُجد */
function key(): string | null {
  const k = process.env.ANTHROPIC_API_KEY?.trim();
  return k ? k : null;
}

/** تطبيع للمقارنة: عربي موحّد، حروف صغيرة، بلا ترقيم ولا فراغات زائدة */
export function normText(s: string): string {
  return s
    .normalize("NFKC")
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ـ/g, "")
    .toLowerCase()
    .replace(/[.,!?;:"'()\[\]\-–—،؛؟«»“”…]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** وصف اليوم الحالي بتوقيت الإمارات (UTC+4) لكشف لخبطة التاريخ */
export function todayLine(now: Date = new Date()): string {
  const uae = new Date(now.getTime() + 4 * 3600 * 1000);
  const day = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][uae.getUTCDay()];
  const month = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ][uae.getUTCMonth()];
  const hh = String(uae.getUTCHours()).padStart(2, "0");
  const mm = String(uae.getUTCMinutes()).padStart(2, "0");
  return `${day} ${uae.getUTCDate()} ${month} ${uae.getUTCFullYear()}, ${hh}:${mm} (UAE time)`;
}

/** نص الطلب: السياق ثم الجملة الجديدة */
export function buildUserMessage(sentence: string, prior: PriorSentence[], now: Date = new Date()): string {
  const ago = (d: number) => (d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`);
  const lines = prior.slice(-MAX_PRIOR).map((p, i) => `${i + 1}. [${ago(p.daysAgo)}] ${p.text.slice(0, 300)}`);
  return [
    `Today is ${todayLine(now)}.`,
    "",
    "Earlier sentences from the same person (oldest first):",
    lines.length ? lines.join("\n") : "(none)",
    "",
    "NEW sentence:",
    sentence.slice(0, 2000),
  ].join("\n");
}

/**
 * مقتطف قصير من الجملة السابقة التي أُعيدت، ليرى الطبيب المرتين معاً.
 * الأرقام تُخفى (قد تكون مبالغ)، والقص عند حد كلمة.
 */
export function earlierQuote(text: string): string {
  const t = text.replace(/[0-9٠-٩][0-9٠-٩.,،]*/g, "…").replace(/\s+/g, " ").trim();
  if (t.length <= MAX_QUOTE) return t;
  const cut = t.slice(0, MAX_QUOTE - 1);
  const sp = cut.lastIndexOf(" ");
  return `${(sp > 30 ? cut.slice(0, sp) : cut).trim()}…`;
}

/**
 * تحقق صارم من رد Claude: نوع معروف، واقتباس موجود فعلاً داخل الجملة الجديدة (ضد الاختلاق)،
 * وبلا تكرار لنفس النوع.
 */
export function sanitizeMarkers(input: unknown, sentence: string, prior: PriorSentence[] = []): Marker[] {
  const shown = prior.slice(-MAX_PRIOR);
  if (!input || typeof input !== "object") return [];
  const raw = (input as Record<string, unknown>).markers;
  if (!Array.isArray(raw)) return [];
  const hay = normText(sentence);
  const out: Marker[] = [];
  for (const r of raw.slice(0, 4)) {
    if (!r || typeof r !== "object") continue;
    const it = r as Record<string, unknown>;
    if (!MARKER_KINDS.includes(it.kind as MarkerKind)) continue;
    const kind = it.kind as MarkerKind;
    const quote = typeof it.quote === "string" ? it.quote.replace(/\s+/g, " ").trim().slice(0, MAX_QUOTE) : "";
    const nq = normText(quote);
    if (!nq || !hay.includes(nq)) continue;
    if (out.some((m) => m.kind === kind)) continue;
    const m: Marker = { kind, quote };
    // رقم الجملة السابقة يُترجم هنا إلى نصها من قائمتنا نحن، فلا يمكن لـ Claude أن يختلقه
    const n = it.earlier;
    if (kind === "repeat" && typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= shown.length) {
      m.earlier = { quote: earlierQuote(shown[n - 1].text), daysAgo: shown[n - 1].daysAgo };
    }
    out.push(m);
  }
  return out;
}

export type MarkerCall = {
  markers: Marker[];
  method: MarkerMethod;
  usage: { inputTokens: number; outputTokens: number } | null;
};

/** Claude أولاً، وعند أي فشل القواعد المحلية. لا يُسجّل النص ولا الرد */
export async function detectMarkers(sentence: string, prior: PriorSentence[], now: Date = new Date()): Promise<MarkerCall> {
  const k = key();
  if (k) {
    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": k, "anthropic-version": API_VERSION },
        body: JSON.stringify({
          model: MARKER_MODEL,
          max_tokens: 400,
          temperature: 0,
          system: MARKER_PROMPT,
          tools: [TOOL],
          tool_choice: { type: "tool", name: TOOL_NAME },
          messages: [{ role: "user", content: buildUserMessage(sentence, prior, now) }],
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as {
          content?: { type?: string; name?: string; input?: unknown }[];
          usage?: { input_tokens?: number; output_tokens?: number };
        };
        const block = (data.content ?? []).find((b) => b?.type === "tool_use" && b?.name === TOOL_NAME);
        const usage = data.usage
          ? { inputTokens: data.usage.input_tokens ?? 0, outputTokens: data.usage.output_tokens ?? 0 }
          : null;
        if (block) return { markers: sanitizeMarkers(block.input, sentence, prior), method: "claude", usage };
        return { markers: detectMarkersByRules(sentence, prior, now), method: "rules", usage };
      }
    } catch {
      // نكمل بالقواعد المحلية
    }
  }
  return { markers: detectMarkersByRules(sentence, prior, now), method: "rules", usage: null };
}

// ---------- القواعد المحلية (احتياط فقط) ----------

const WORD_FINDING = [
  "هداك الشي", "هذاك الشي", "هاداك الشي", "هديك الشغله", "هديك الشغلة", "الشغله هي", "الشغلة هي", "الغرض هداك",
  "الغرض هذاك", "شو اسمه", "شو اسمها", "شو بيسموه", "شو بيسموها", "ايش اسمه", "ايش اسمها", "وش اسمه", "وش اسمها",
  "اسمه ايه", "اسمها ايه", "الحاجه دي", "الحاجة دي", "اللي بتعرفه", "اللي تعرفه", "نسيت اسمه", "نسيت اسمها",
  "نسيت شو اسمه", "ما بتذكر اسمه", "مو متذكر اسمه", "the thing", "thingy", "thingamajig", "whatchamacallit",
  "what's it called", "whats it called", "what is it called", "you know, that", "forgot the word", "forgot what it's called",
  "can't remember the name", "cant remember the name",
];
const TRAILING = [
  "شو كنت بدي قول", "شو كنت بدي", "نسيت شو كنت", "خلص مش مهم", "خلص مو مهم", "ما بعرف شو كنت",
  "ايش كنت ابي اقول", "وش كنت ابي", "كنت عايز اقول ايه", "never mind", "nevermind", "forget it",
  "i forgot what i was saying", "what was i saying", "where was i",
];
const TIME_CONFUSION = [
  "شو اليوم", "اي يوم اليوم", "ايش اليوم", "وش اليوم", "النهارده ايه", "كم التاريخ", "قديش التاريخ", "شو التاريخ",
  "ما بعرف اي يوم", "ما بعرف شو اليوم", "نسيت اي يوم", "what day is it", "what day is today", "what's the date",
  "whats the date", "what is the date", "is it monday", "not sure what day",
];
const QUESTION_START = /^(شو|ايش|وش|ليش|وين|امتى|متى|كيف|هل|ايمت|قديش|كم|what|when|where|why|how|did|do|is|are|who)\b/;

function findPhrase(n: string, list: string[]): string | null {
  for (const p of list) {
    const np = normText(p);
    if (np && (` ${n} `).includes(` ${np} `)) return p;
  }
  return null;
}

function tokens(n: string): Set<string> {
  return new Set(n.split(" ").filter((w) => w.length >= 3));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

/** قواعد بسيطة: عبارات ثابتة، وتكرار السؤال نفسه فقط (لا تميّز القصص من الروتين) */
export function detectMarkersByRules(sentence: string, prior: PriorSentence[], _now: Date = new Date()): Marker[] {
  const n = normText(sentence);
  const out: Marker[] = [];
  const wf = findPhrase(n, WORD_FINDING);
  if (wf) out.push({ kind: "wordFinding", quote: wf });
  const tc = findPhrase(n, TIME_CONFUSION);
  if (tc) out.push({ kind: "timeConfusion", quote: tc });
  const tr = findPhrase(n, TRAILING) ?? (/(\.\.\.|…)\s*$/.test(sentence.trim()) ? "..." : null);
  if (tr) out.push({ kind: "trailing", quote: tr });
  const isQuestion = /[?؟]\s*$/.test(sentence.trim()) || QUESTION_START.test(n);
  if (isQuestion) {
    const mine = tokens(n);
    const hit = prior.find((p) => p.daysAgo <= 2 && jaccard(mine, tokens(normText(p.text))) >= 0.6);
    if (hit) {
      out.push({
        kind: "repeat",
        quote: sentence.trim().slice(0, MAX_QUOTE),
        earlier: { quote: earlierQuote(hit.text), daysAgo: hit.daysAgo },
      });
    }
  }
  return out;
}

/** تحويل القيمة المخزّنة (Json) إلى قائمة علامات صالحة */
export function parseStored(v: unknown): Marker[] {
  if (!Array.isArray(v)) return [];
  const out: Marker[] = [];
  for (const r of v) {
    if (!r || typeof r !== "object") continue;
    const it = r as Record<string, unknown>;
    if (!MARKER_KINDS.includes(it.kind as MarkerKind) || typeof it.quote !== "string") continue;
    const m: Marker = { kind: it.kind as MarkerKind, quote: it.quote.slice(0, MAX_QUOTE) };
    const e = it.earlier as Record<string, unknown> | undefined;
    if (
      m.kind === "repeat" && e && typeof e === "object" && typeof e.quote === "string" &&
      typeof e.daysAgo === "number" && Number.isInteger(e.daysAgo) && e.daysAgo >= 0
    ) {
      m.earlier = { quote: e.quote.slice(0, MAX_QUOTE), daysAgo: e.daysAgo };
    }
    out.push(m);
  }
  return out;
}
