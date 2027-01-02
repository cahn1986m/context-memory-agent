// حفظ وقراءة ملفات الناس والأماكن. كل شي ملفوف بـ try/catch: إذا الجداول مش موجودة، التطبيق بيكمل عادي.

import { prisma } from "./db";
import { nameKey, sentimentOf, findMentioned, recallLine, agoText, isFamily, type LifeItemLite } from "./life";
import type { LifeExtract } from "./lifeAi";

const MAX_KNOWN = 60;

/** الملفات مع تجاربها، الأحدث أولاً */
export async function loadLife(cycleId: string, take = 200): Promise<LifeItemLite[]> {
  try {
    const rows = await prisma.lifeItem.findMany({
      where: { cycleId },
      orderBy: { lastAt: "desc" },
      take,
      include: { mentions: { orderBy: { createdAt: "desc" }, take: 12 } },
    });
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      name: r.name,
      key: r.key,
      role: r.role,
      sentiment: r.sentiment,
      wish: r.wish,
      lastAt: r.lastAt,
      mentions: r.mentions.map((m) => ({ what: m.what, saidBy: m.saidBy, sentiment: m.sentiment, createdAt: m.createdAt, entryId: m.entryId })),
    }));
  } catch {
    return [];
  }
}

/** أسماء الملفات المعروفة لـ Claude (بلا تجارب) */
export function knownList(items: LifeItemLite[]) {
  return items.slice(0, MAX_KNOWN).map((i) => ({ name: i.name, kind: i.kind, role: i.role }));
}

/** ملف انذكر بالجملة: للواجهة (اسم، نوع، جديد ولا لأ، الانطباع، ومين حكاله) */
export type TouchedLife = { id: string; name: string; kind: string; isNew: boolean; sentiment: string; saidBy: string | null };

/**
 * يحفظ يلي طلّعه Claude من الجملة: ملف جديد أو تجربة جديدة لملف موجود.
 * يرجّع أرقام الملفات يلي انذكرت (حتى نطلّع سطر التذكير).
 */
export async function saveLife(
  cycleId: string,
  entryId: string | null,
  dayIndex: number,
  found: LifeExtract | null,
  known: LifeItemLite[],
): Promise<string[]> {
  return (await saveLifeDetailed(cycleId, entryId, dayIndex, found, known)).map((t) => t.id);
}

/** متل saveLife، بس بيرجّع تفاصيل كل ملف انذكر */
export async function saveLifeDetailed(
  cycleId: string,
  entryId: string | null,
  dayIndex: number,
  found: LifeExtract | null,
  known: LifeItemLite[],
): Promise<TouchedLife[]> {
  if (!found?.items.length) return [];
  const touched: TouchedLife[] = [];
  const now = new Date();
  for (const f of found.items) {
    // "بدي جرّبه" بتخص المكان أو الخدمة، مش الشخص يلي حكى عنه
    if (f.kind === "person") f.wish = null;
    // العيلة ما منحكم عليها: لا منيح ولا مزعج
    if (f.kind === "person" && isFamily(`${f.name} ${f.role ?? ""}`)) f.sentiment = "neutral";
    try {
      const fromIndex = f.known ? known[f.known - 1] : undefined;
      const key = fromIndex?.key ?? nameKey(f.name);
      if (key.length < 2) continue;
      const existing: { id: string; name: string; kind: string } | undefined =
        fromIndex ??
        known.find((k) => k.key === key) ??
        (await prisma.lifeItem
          .findUnique({ where: { cycleId_key: { cycleId, key } } })
          .then((r) => (r ? { id: r.id, name: r.name, kind: r.kind } : undefined)));
      const itemId = existing
        ? existing.id
        : (
            await prisma.lifeItem.create({
              data: { cycleId, kind: f.kind, name: f.name, key, role: f.role, sentiment: "neutral", wish: f.wish === "want", lastAt: now },
            })
          ).id;
      await prisma.lifeMention.create({
        data: { cycleId, itemId, entryId, dayIndex, what: f.what, saidBy: f.saidBy, sentiment: f.sentiment },
      });
      const ms = await prisma.lifeMention.findMany({ where: { itemId }, select: { sentiment: true, createdAt: true } });
      const sentiment = sentimentOf(ms);
      await prisma.lifeItem.update({
        where: { id: itemId },
        data: {
          sentiment,
          lastAt: now,
          ...(f.role && existing ? { role: f.role } : {}),
          ...(f.wish === "want" ? { wish: true } : f.wish === "done" ? { wish: false } : {}),
        },
      });
      touched.push({
        id: itemId,
        name: existing?.name ?? f.name,
        kind: existing?.kind ?? f.kind,
        isNew: !existing,
        sentiment,
        saidBy: f.saidBy ?? null,
      });
    } catch {
      // ملف واحد فشل: الباقي بيكمل
    }
  }
  return touched;
}

/**
 * سطور التذكير لحالها: الملفات المعروفة يلي انذكرت بالجملة (بالكود أو حسب Claude)، وإلها تجربة سابقة.
 * سطر واحد بالعادة، اتنين كحد أقصى.
 */
export function recallLines(
  text: string,
  known: LifeItemLite[],
  found: LifeExtract | null,
  lang: "ar" | "en",
  now: Date,
): string[] {
  const byCode = findMentioned(text, known);
  const byAi = (found?.items ?? []).map((f) => (f.known ? known[f.known - 1] : undefined)).filter((x): x is LifeItemLite => !!x);
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const it of [...byCode, ...byAi]) {
    if (seen.has(it.id)) continue;
    seen.add(it.id);
    const line = recallLine(it, lang, now);
    if (line) lines.push(line);
    if (lines.length >= 2) break;
  }
  return lines;
}

/** الملفات كنص مرقّم لـ Claude حتى يجاوب منها */
export function filesText(items: LifeItemLite[], now: Date): string {
  return items
    .map((it, i) => {
      const head = `${i + 1}. ${it.name} [${it.kind}${it.role ? `, ${it.role}` : ""}${it.wish ? ", user wants to try it" : ""}; overall: ${it.sentiment}]`;
      const lines = it.mentions
        .slice(0, 5)
        .map((m) => `   - ${m.what}${m.saidBy ? ` (said by ${m.saidBy})` : ""} [${m.sentiment}, ${agoText(m.createdAt, now, "en")}]`);
      return [head, ...lines].join("\n");
    })
    .join("\n");
}
