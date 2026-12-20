// ملفات الناس والأماكن للمستخدم التجريبي (إنكليزي): شهرين من الحياة حتى تبين لحظة "بيتذكر عنك" بالفيديو.
// أسماء المحلات مخترعة. التجارب مكتوبة كأنها من ملاحظات المستخدم نفسه.

import { prisma } from "./db";
import { DAY_MS } from "./cycle";
import { nameKey, sentimentOf, isFamily } from "./life";

type M = { d: number; what: string; s: "good" | "bad" | "mixed" | "neutral"; by?: string };
type I = { kind: "person" | "place" | "service"; name: string; role: string; wish?: boolean; m: M[] };

export const DEMO_LIFE: I[] = [
  {
    kind: "person",
    name: "Abu Khaled",
    role: "contractor (painting & repairs)",
    m: [
      { d: 55, what: "Started repainting the living room, promised to finish in one week", s: "neutral" },
      { d: 41, what: "Finished the living room three weeks late and asked for 600 AED more than agreed", s: "bad" },
      { d: 38, what: "He had trouble with him too, he stopped answering the phone mid-job", s: "bad", by: "Samer" },
    ],
  },
  {
    kind: "person",
    name: "Majed",
    role: "contractor",
    m: [
      { d: 19, what: "Renovated his kitchen on time and left the place clean", s: "good", by: "Fadi" },
      { d: 6, what: "Gave a fair price and fixed a leak for free", s: "good", by: "Fadi" },
    ],
  },
  {
    kind: "person",
    name: "Samer",
    role: "friend",
    m: [
      { d: 38, what: "Had coffee together, he told me about his bad contractor", s: "neutral" },
      { d: 12, what: "Helped me carry the new sofa upstairs", s: "good" },
    ],
  },
  { kind: "person", name: "Fadi", role: "friend", m: [{ d: 19, what: "Showed me photos of his new kitchen", s: "good" }] },
  {
    kind: "person",
    name: "Dr. Lina",
    role: "dentist, Al Nahda clinic",
    m: [
      { d: 47, what: "Fixed my tooth with no pain at all, very gentle", s: "good" },
      { d: 2, what: "Next check-up is due in March", s: "neutral" },
    ],
  },
  {
    kind: "place",
    name: "Golden Lamb",
    role: "mandi restaurant",
    wish: true,
    m: [
      { d: 10, what: "The lamb mandi there is the best in the area", s: "good", by: "Omar" },
      { d: 10, what: "Want to try it with the family one evening", s: "neutral" },
    ],
  },
  { kind: "place", name: "Blue Cup Cafe", role: "cafe", m: [{ d: 27, what: "Coffee was cold and the service was very slow", s: "bad" }] },
  { kind: "place", name: "Olive Tree", role: "Lebanese restaurant", m: [{ d: 34, what: "Dinner with the family, the kids loved the manakish", s: "good" }] },
  { kind: "service", name: "Speedy Garage", role: "car garage", m: [{ d: 50, what: "Oil change was cheap but they kept the car all day", s: "mixed" }] },
  {
    kind: "place",
    name: "Hatta Dam",
    role: "weekend trip",
    wish: true,
    m: [{ d: 8, what: "Want to take the kids kayaking there one weekend", s: "neutral" }],
  },
  {
    kind: "person",
    name: "Mr. Khalid",
    role: "finance manager",
    m: [
      { d: 24, what: "Still hasn't approved the budget file", s: "neutral" },
      { d: 4, what: "Approved the budget and thanked me for the clear report", s: "good" },
    ],
  },
  { kind: "person", name: "Sara", role: "colleague, design team", m: [{ d: 30, what: "She is moving to Abu Dhabi next month", s: "neutral" }] },
  { kind: "person", name: "Hassan", role: "old college friend", m: [{ d: 22, what: "Met him at the mall, he is opening a print shop", s: "good" }] },
  { kind: "person", name: "Omar", role: "son", m: [{ d: 3, what: "Visited in the evening and brought sweets", s: "good" }] },
];

/** يكتب ملفات الديمو لدورة (بعد مسح القديم). المرجع هو الآن، فالتواريخ بتضل "قبل كذا يوم" بكل كبسة */
export async function seedDemoLife(cycleId: string, startedAt: Date, now = new Date()): Promise<number> {
  try {
    await prisma.lifeItem.deleteMany({ where: { cycleId } });
    let n = 0;
    for (const it of DEMO_LIFE) {
      const ms = it.m.map((m, i) => ({ ...m, at: new Date(now.getTime() - m.d * DAY_MS - (3 + i) * 3600_000) }));
      const lastAt = new Date(Math.max(...ms.map((m) => m.at.getTime())));
      const row = await prisma.lifeItem.create({
        data: {
          cycleId,
          kind: it.kind,
          name: it.name,
          key: nameKey(it.name),
          role: it.role,
          wish: !!it.wish,
          sentiment: isFamily(`${it.name} ${it.role}`) ? "neutral" : sentimentOf(ms.map((m) => ({ sentiment: m.s, createdAt: m.at }))),
          lastAt,
          createdAt: ms[0].at,
        },
      });
      await prisma.lifeMention.createMany({
        data: ms.map((m) => ({
          cycleId,
          itemId: row.id,
          dayIndex: Math.floor((m.at.getTime() - startedAt.getTime()) / DAY_MS) + 1,
          what: m.what,
          saidBy: m.by ?? null,
          sentiment: m.s,
          createdAt: m.at,
        })),
      });
      n++;
    }
    return n;
  } catch {
    // الجداول مش موجودة بعد: الديمو بيكمل بلاها
    return 0;
  }
}
