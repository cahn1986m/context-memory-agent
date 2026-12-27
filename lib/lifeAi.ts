// Claude للذاكرة التانية: يطلّع الناس والأماكن من الجملة، ويجاوب "بدي مقاول" من ملفات المستخدم.
// بلا مفتاح أو عند أي فشل: null، والتطبيق بيكمل بالمطابقة بالكود. لا يُرسل إلا نص الجملة وأسماء الملفات.

import { claudeKey, AI_MODEL } from "./ai";
import { levantineFix } from "./life";
import { prisma } from "./db";

/** آخر خطأ من موديل (رقم ونوع فقط، بلا نص المستخدم) حتى نعرف ليش ما اشتغل الموديل الأقوى */
async function noteFailure(model: string, what: string): Promise<void> {
  console.warn("[life] model call failed", model, what);
  try {
    const value = `${new Date().toISOString()} ${model} ${what}`.slice(0, 300);
    for (const key of ["lastModelError", `lastModelError:${model}`]) {
      await prisma.appSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
    }
  } catch {
    // تجاهل
  }
}

export const LIFE_MODEL = AI_MODEL;
// الأسئلة ("بدي مقاول") بموديل أقوى: أدق بالتفاصيل والعربي. إذا ما اشتغل، الأقدم ثم Haiku
// الأقوى أولاً، وإذا رفض بيرجع لحاله للأسرع. Sonnet 4.5 انلغى من Anthropic فانشال.
export const ASK_MODELS = ["claude-sonnet-5-5", AI_MODEL] as const;

/** الموديلات الجديدة (Sonnet 5.5) ما بتقبل إجبار الأداة، وبتفكّر لحالها */
function isNewGen(model: string): boolean {
  return /^claude-(sonnet|opus)-5/.test(model);
}
const API_URL = "https://api.anthropic.com/v1/messages";
const TIMEOUT_MS = 8000;

const KINDS = ["person", "place", "service"] as const;
const SENTS = ["good", "bad", "mixed", "neutral"] as const;
const MOODS = ["calm", "stressed", "low", "positive", "neutral"] as const;

export type Usage = { inputTokens: number; outputTokens: number };
export type LifeFound = {
  name: string;
  kind: (typeof KINDS)[number];
  role: string | null;
  what: string;
  saidBy: string | null;
  sentiment: (typeof SENTS)[number];
  /** want: بدو يجرّبه لاحقاً، done: جرّبه هلّق (بيسكّر الأمنية) */
  wish: "want" | "done" | null;
  /** رقم الملف المعروف إذا هو نفسه */
  known: number | null;
};
export type LifeExtract = { items: LifeFound[]; mood: (typeof MOODS)[number] | null };
export type KnownLite = { name: string; kind: string; role: string | null };

const EXTRACT_PROMPT = `You read one short daily voice/diary note from a user and pull out the people, places and services in it, so the app can remember them for the user later.
The note may be Arabic (often Levantine/Gulf dialect), English, or mixed.
- "name": write it exactly as it appears in the note, in the same script and spelling (an Arabic name stays in Arabic letters, e.g. "بيت الفحم", never "Bayt Al Fahm"). For a known item, reuse its name from the list.
- Include: named people ("Samer", "Abu Khaled", "Dr. Lina") or clearly identified ones ("my contractor", "my dentist"); places such as restaurants, cafes, shops, clinics, garages, malls, trip destinations; services or businesses.
- Do NOT include: the user, generic words with no identity ("someone", "the office", "home", "work"), the app itself, money amounts as items, or objects and belongings (a car, phone, house, money, a project), or work items and documents (a proposal, report, file, invoice, meeting, task). A "service" is a business or a worker the user deals with (a garage, a contractor, a clinic). A "place" is somewhere the user can go (a restaurant, shop, park, city, clinic).
- Family members (wife, husband, children, parents, siblings, e.g. "مرتي", "زوجتي", "ابني", "أمي"): sentiment is always "neutral". Never judge family, even after an argument.
- "what" must come only from the words about THIS item. A note can hold several unrelated topics: never attach one topic to another item.
- If a listed known item is the same person/place (same name, a nickname, or a clear reference), set "known" to its number and reuse its name.
- "what": what happened or what was said about this item, in ONE short phrase in the SAME language as the note (max 15 words), from the note only, in the user's own voice (first person, "I", "أنا"). Never invent.
- "said_by": if someone else told the user about this item (e.g. "Samer said he suffered with him"), the name of that person; else omit.
- "sentiment": the experience with this item in this note: good, bad, mixed, or neutral (plain fact, appointment, plan).
- "wish": "want" if the user says they want to try/visit/go to it later; "done" if they say they just tried/visited it; else omit.
- "role": a short label in the note's language (e.g. "مقاول", "مطعم", "contractor", "dentist", "friend") if clear.
- "mood": signs of stress or low mood in the WORDS of the note only (calm, stressed, low, positive, neutral). This is a word-level sign, not a diagnosis. Use neutral when unclear.
- Use the record_life tool. If nothing qualifies, return an empty items list.`;

const EXTRACT_TOOL = {
  name: "record_life",
  description: "Record the people, places and services mentioned in the note.",
  input_schema: {
    type: "object",
    properties: {
      items: {
        type: "array",
        maxItems: 6,
        items: {
          type: "object",
          properties: {
            name: { type: "string" },
            kind: { type: "string", enum: [...KINDS] },
            role: { type: "string" },
            what: { type: "string" },
            said_by: { type: "string" },
            sentiment: { type: "string", enum: [...SENTS] },
            wish: { type: "string", enum: ["want", "done"] },
            known: { type: "integer" },
          },
          required: ["name", "kind", "what", "sentiment"],
        },
      },
      mood: { type: "string", enum: [...MOODS] },
    },
    required: ["items"],
  },
};

export async function callTool(
  system: string,
  tool: { name: string },
  user: string,
  maxTokens: number,
  model: string = LIFE_MODEL,
): Promise<{ input: unknown; usage: Usage | null; ok: boolean }> {
  const key = claudeKey();
  if (!key) return { input: null, usage: null, ok: false };
  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify(
        isNewGen(model)
          ? {
              model,
              // التفكير شغّال دايماً عالجديد: نعطيه مجال أوسع ومجهود خفيف ليضل سريع ورخيص
              max_tokens: Math.max(maxTokens, 2000),
              output_config: { effort: "low" },
              system,
              tools: [tool],
              tool_choice: { type: "auto" },
              messages: [{ role: "user", content: user }],
            }
          : {
              model,
              max_tokens: maxTokens,
              system,
              tools: [tool],
              tool_choice: { type: "tool", name: tool.name },
              messages: [{ role: "user", content: user }],
            },
      ),
      // الموديل الأقوى أبطأ شوي: مهلة أطول للأسئلة
      signal: AbortSignal.timeout(model.includes("sonnet") ? 25000 : TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) {
      // رقم الخطأ ونوعه فقط، بلا أي نص من المستخدم
      // رسالة الخطأ من Anthropic بتحكي عن الطلب، ما فيها نص المستخدم
      const err = (await res.json().catch(() => null)) as { error?: { type?: string; message?: string } } | null;
      await noteFailure(model, `${res.status} ${err?.error?.type ?? ""} ${(err?.error?.message ?? "").slice(0, 160)}`);
      return { input: null, usage: null, ok: false };
    }
    const data = (await res.json()) as {
      content?: { type?: string; name?: string; input?: unknown }[];
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const block = (data.content ?? []).find((b) => b?.type === "tool_use" && b?.name === tool.name);
    const usage = data.usage ? { inputTokens: data.usage.input_tokens ?? 0, outputTokens: data.usage.output_tokens ?? 0 } : null;
    if (!block) await noteFailure(model, "no tool call");
    return { input: block?.input ?? null, usage, ok: !!block };
  } catch (e) {
    await noteFailure(model, (e as Error)?.name ?? "error");
    return { input: null, usage: null, ok: false };
  }
}

function str(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const s = v.replace(/\s+/g, " ").trim().slice(0, max);
  return s || null;
}

export function sanitizeExtract(input: unknown, knownCount: number): LifeExtract | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  const raw = Array.isArray(o.items) ? o.items.slice(0, 6) : [];
  const items: LifeFound[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const it = r as Record<string, unknown>;
    const name = str(it.name, 60);
    const what = str(it.what, 160);
    if (!name || !what) continue;
    if (!KINDS.includes(it.kind as (typeof KINDS)[number])) continue;
    const known = typeof it.known === "number" && Number.isInteger(it.known) && it.known >= 1 && it.known <= knownCount ? it.known : null;
    items.push({
      name,
      kind: it.kind as LifeFound["kind"],
      role: str(it.role, 40),
      what,
      saidBy: str(it.said_by, 40),
      sentiment: SENTS.includes(it.sentiment as (typeof SENTS)[number]) ? (it.sentiment as LifeFound["sentiment"]) : "neutral",
      wish: it.wish === "want" || it.wish === "done" ? it.wish : null,
      known,
    });
  }
  const mood = MOODS.includes(o.mood as (typeof MOODS)[number]) ? (o.mood as LifeExtract["mood"]) : null;
  return { items, mood };
}

/** يطلّع الناس والأماكن من الجملة. known: آخر الملفات المعروفة (أسماء وأدوار فقط) */
export async function extractLife(text: string, known: KnownLite[]): Promise<{ result: LifeExtract | null; usage: Usage | null }> {
  const list = known.length
    ? known.map((k, i) => `${i + 1}. ${k.name} (${k.kind}${k.role ? `, ${k.role}` : ""})`).join("\n")
    : "(none yet)";
  const user = `Known items:\n${list}\n\nNote:\n${text}`;
  const { input, usage } = await callTool(EXTRACT_PROMPT, EXTRACT_TOOL, user, 700);
  return { result: sanitizeExtract(input, known.length), usage };
}

// ===== الجواب من حياة المستخدم =====

const ANSWER_PROMPT = `You are the user's second memory. The user asks a question; you answer ONLY from their own memory files below (people, places, services they mentioned in past notes, with what happened and who said it).
- Answer in the language given, speaking to the user ("you"), in at most 2 short sentences, with no dashes.
  "ar" = spoken Syrian/Levantine Arabic as in Damascus (e.g. "منيح"، "بس"، "هيك"، "انتبه من"، "حكالك"، "كان معك")، never Egyptian or Gulf words (no "كويس"، "ميعاد"، "زين"، "حاجات"، "حاجة"، "عايز"، "دلوقتي"، "إيه"، "كده"، "ليه"؛ say "شغلات"، "شي"، "بدك"، "هلق"، "شو"، "هيك"، "ليش"). Keep people's and places' names exactly as written in the files. When the files are in English, put their meaning into everyday Syrian words, not word by word (e.g. "living room" = "الصالون", "kayaking" = "الكاياك", "AED" = "درهم").
  "en" = plain, friendly English.
- Recommend what went well or what they wanted to try; warn about bad experiences when relevant (e.g. asking for a contractor: suggest the one a friend praised, warn about the one who was late). Mention who said it when that matters.
- Every part of your answer must come from a file. Say only what the file says: no filler, no added praise, no description of a place, no "there are nice things to do there", no guesses about why or how. If the files hold one fact, answer in one sentence.
- Never invent people, places, facts, numbers or opinions that are not in the files. Copy numbers and durations exactly ("three weeks late" stays three weeks); the "[... ago]" tag is only when it was noted, not how long something took. Do not give general advice.
- If no file answers the question, set relevant to false.
- Use the answer_from_memory tool.`;

const ANSWER_TOOL = {
  name: "answer_from_memory",
  description: "Answer the user's question from their memory files.",
  input_schema: {
    type: "object",
    properties: {
      relevant: { type: "boolean" },
      answer: { type: "string" },
      files: { type: "array", items: { type: "integer" }, maxItems: 3, description: "Numbers of only the files your answer talks about, best first." },
    },
    required: ["relevant"],
  },
};

export type LifeAnswer = { relevant: boolean; answer: string | null; files: number[] };

export async function answerFromLife(
  question: string,
  filesText: string,
  count: number,
  lang: "ar" | "en",
): Promise<{ result: LifeAnswer | null; usage: Usage | null; model: string }> {
  const user = `Language: ${lang}\n\nMemory files:\n${filesText}\n\nQuestion:\n${question}`;
  let input: unknown = null;
  let usage: Usage | null = null;
  let model: string = ASK_MODELS[0];
  for (const m of ASK_MODELS) {
    model = m;
    const r = await callTool(ANSWER_PROMPT, ANSWER_TOOL, user, 400, m);
    input = r.input;
    usage = r.usage;
    if (r.ok) break;
  }
  if (!input || typeof input !== "object") return { result: null, usage, model };
  const o = input as Record<string, unknown>;
  const files = Array.isArray(o.files)
    ? o.files.filter((n): n is number => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= count).slice(0, 4)
    : [];
  const raw = str(o.answer, 500);
  const answer = raw && lang === "ar" ? levantineFix(raw) : raw;
  return { result: { relevant: o.relevant === true && !!answer, answer, files }, usage, model };
}
