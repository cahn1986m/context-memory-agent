import { test } from "node:test";
import assert from "node:assert/strict";
import { nameKey, findMentioned, sentimentOf, recallLine, pickForQuestion, localLifeAnswer, agoText, levantineFix, type LifeItemLite } from "../lib/life.ts";

const DAY = 24 * 3600_000;
const now = new Date("2026-12-20T10:00:00Z");
const ago = (d: number) => new Date(now.getTime() - d * DAY);

function item(p: Partial<LifeItemLite> & { name: string }): LifeItemLite {
  return {
    id: p.name,
    kind: p.kind ?? "person",
    name: p.name,
    key: nameKey(p.name),
    role: p.role ?? null,
    sentiment: p.sentiment ?? "neutral",
    wish: p.wish ?? false,
    lastAt: p.lastAt ?? ago(1),
    mentions: p.mentions ?? [],
  };
}

const abuKhaled = item({
  name: "Abu Khaled",
  role: "contractor",
  sentiment: "bad",
  mentions: [
    { what: "Started the living room", saidBy: null, sentiment: "neutral", createdAt: ago(55) },
    { what: "Finished three weeks late and asked for 600 AED more", saidBy: null, sentiment: "bad", createdAt: ago(41) },
    { what: "He stopped answering the phone", saidBy: "Samer", sentiment: "bad", createdAt: ago(38) },
  ],
});
const majed = item({
  name: "Majed",
  role: "contractor",
  sentiment: "good",
  mentions: [{ what: "Renovated his kitchen on time", saidBy: "Fadi", sentiment: "good", createdAt: ago(19) }],
});
const mandi = item({
  name: "Golden Lamb",
  kind: "place",
  role: "mandi restaurant",
  wish: true,
  sentiment: "good",
  mentions: [{ what: "Best lamb in the area", saidBy: "Omar", sentiment: "good", createdAt: ago(10) }],
});
const cafe = item({ name: "Blue Cup Cafe", kind: "place", role: "cafe", sentiment: "bad", mentions: [{ what: "Coffee was cold", saidBy: null, sentiment: "bad", createdAt: ago(27) }] });
const abuAr = item({ name: "أبو خالد", role: "مقاول", sentiment: "bad", mentions: [{ what: "تأخر 3 أسابيع بالتسليم", saidBy: null, sentiment: "bad", createdAt: ago(30) }] });
const all = [abuKhaled, majed, mandi, cafe, abuAr];

test("nameKey drops titles and normalizes Arabic", () => {
  assert.equal(nameKey("Mr. Khalid"), "khalid");
  assert.equal(nameKey("Dr. Lina"), "lina");
  assert.equal(nameKey("أبو خالد"), nameKey("ابو خالد"));
  assert.equal(nameKey("الدكتورة لينا"), "لينا");
});

test("findMentioned matches names in English and Arabic, with attached letters", () => {
  assert.deepEqual(findMentioned("Tomorrow I'm meeting Abu Khaled for a paint quote", all).map((x) => x.name), ["Abu Khaled"]);
  assert.deepEqual(findMentioned("بكرا عندي موعد مع ابو خالد", all).map((x) => x.name), ["أبو خالد"]);
  assert.deepEqual(findMentioned("حكيت لأبو خالد", all).map((x) => x.name), ["أبو خالد"]);
  assert.deepEqual(findMentioned("Went to the gym", all), []);
  // ما بيطابق جزء من كلمة
  assert.deepEqual(findMentioned("Majedi is a different word", all), []);
});

test("sentimentOf: last clear experience wins", () => {
  assert.equal(sentimentOf([{ sentiment: "good", createdAt: ago(10) }, { sentiment: "bad", createdAt: ago(2) }]), "bad");
  assert.equal(sentimentOf([{ sentiment: "neutral", createdAt: ago(1) }]), "neutral");
});

test("recallLine prefers the user's own bad experience", () => {
  const line = recallLine(abuKhaled, "en", now)!;
  assert.match(line, /^Last time with Abu Khaled: finished three weeks late/);
  assert.match(line, /6 weeks ago/);
  const ar = recallLine(abuAr, "ar", now)!;
  assert.equal(ar, "آخر مرة مع أبو خالد: تأخر 3 أسابيع بالتسليم (قبل 4 أسابيع).");
  const heard = recallLine(majed, "en", now)!;
  assert.match(heard, /^About Majed, Fadi said: renovated/);
});

test("recallLine ignores what was just saved", () => {
  const fresh = item({ name: "Nour", mentions: [{ what: "New friend", saidBy: null, sentiment: "good", createdAt: now }] });
  assert.equal(recallLine(fresh, "en", now), null);
});

test("pickForQuestion: contractor and food questions", () => {
  const c = pickForQuestion("I need a contractor", all).map((x) => x.name);
  assert.equal(c[0], "Majed");
  assert.ok(c.includes("Abu Khaled"));
  assert.equal(pickForQuestion("What should I eat tonight?", all)[0].name, "Golden Lamb");
  assert.equal(pickForQuestion("بدي مقاول", all).some((x) => x.name === "أبو خالد"), true);
});

test("localLifeAnswer recommends and warns", () => {
  const a = localLifeAnswer("I need a contractor", all, "en")!;
  assert.match(a.answer, /Majed/);
  assert.match(a.answer, /careful with Abu Khaled/);
  assert.equal(localLifeAnswer("What is the weather?", all, "en"), null);
});

test("agoText", () => {
  assert.equal(agoText(ago(0), now, "ar"), "اليوم");
  assert.equal(agoText(ago(14), now, "ar"), "قبل أسبوعين");
  assert.equal(agoText(ago(60), now, "en"), "2 months ago");
});

test("isFamily: family words, not friends", async () => {
  const { isFamily } = await import("../lib/life.ts");
  assert.equal(isFamily("مرتي الزوجة"), true);
  assert.equal(isFamily("Omar son"), true);
  assert.equal(isFamily("Samer friend"), false);
  assert.equal(isFamily("Abu Khaled contractor"), false);
});

test("isFamily ignores words that only contain a family word", async () => {
  const { isFamily } = await import("../lib/life.ts");
  assert.equal(isFamily("ابنية المكتب"), false);
  assert.equal(isFamily("الزوجة"), true);
});

test("levantineFix swaps whole words only", () => {
  assert.equal(levantineFix("فيها حاجات حلوة وكويس كده"), "فيها شغلات حلوة ومنيح هيك");
  assert.equal(levantineFix("حاجات حلوة، كويس."), "شغلات حلوة، منيح.");
  assert.equal(levantineFix("الحاجات"), "الشغلات");
  assert.equal(levantineFix("600 دهم زيادة"), "600 درهم زيادة");
  assert.equal(levantineFix("Hatta Dam منيح"), "Hatta Dam منيح");
});

test("levantineFix swaps English loanwords", () => {
  assert.equal(levantineFix("دفعة الكلاينت متأخرة والديدلاين قرّب"), "دفعة الزبون متأخرة والموعد قرّب");
  assert.equal(levantineFix("وكلاينت جديد"), "وزبون جديد");
});
