import { test } from "node:test";
import assert from "node:assert/strict";
import { detectAsk, periodRange, moneyAnswer, txLine, tasksAnswer, openAnswer, topicOf, txMatches } from "../lib/askIntent.ts";

test("money questions in Arabic and English", () => {
  assert.deepEqual(detectAsk("شو صرفت اليوم؟"), { kind: "money", period: "today", income: false });
  assert.equal(detectAsk("كم صرفت هالاسبوع").period, "week");
  assert.equal(detectAsk("كم دفعت مبارح").period, "yesterday");
  assert.equal(detectAsk("مصاريف الشهر").period, "month");
  assert.equal(detectAsk("how much did I spend this week?").kind, "money");
  assert.equal(detectAsk("كم قبضت هالشهر").income, true);
});

test("task questions and plain search", () => {
  assert.equal(detectAsk("شو باقي علي اليوم؟").kind, "tasks");
  assert.equal(detectAsk("شو عندي مهام").kind, "tasks");
  assert.equal(detectAsk("what's left to do today").kind, "tasks");
  assert.equal(detectAsk("شو كتبت عن تقرير المبيعات").kind, "search");
});

test("period ranges follow the UAE day", () => {
  const now = new Date("2026-12-17T07:00:00Z"); // 11:00 UAE
  const today = periodRange("today", now);
  assert.equal(today.from!.toISOString(), "2026-12-16T20:00:00.000Z");
  assert.equal(periodRange("yesterday", now).from!.toISOString(), "2026-12-15T20:00:00.000Z");
  assert.equal(periodRange("week", now).from!.toISOString(), "2026-12-10T20:00:00.000Z");
  assert.equal(periodRange("all", now).from, null);
});

test("money answer totals by currency", () => {
  const txs = [
    { amount: 25, currency: null, note: "قهوة", category: "food" },
    { amount: 15, currency: "AED", note: "تكسي", category: "transport" },
  ];
  assert.equal(moneyAnswer("ar", "today", false, txs), "صرفت اليوم 40 درهم، على مرتين.");
  assert.equal(moneyAnswer("ar", "week", false, []), "ما سجّلت أي مصروف بآخر 7 أيام.");
  assert.equal(moneyAnswer("en", "today", false, txs.slice(0, 1)), "You spent AED 25 today, in 1 payment.");
  assert.equal(
    moneyAnswer("ar", "today", false, [...txs, { amount: 10, currency: "USD", note: null, category: "other" }]),
    "صرفت اليوم 40 درهم و10 USD، على 3 مرات.",
  );
  assert.equal(txLine(txs[0], "ar"), "25 درهم · قهوة");
});

test("topic of a spending question", () => {
  const t = topicOf("كم صرفت على القهوة اليوم؟")!;
  assert.equal(t.show, "القهوة");
  assert.equal(t.key, "قهوه");
  assert.equal(topicOf("كم صرفت عالبنزين")!.key, "بنزين");
  assert.equal(topicOf("شو صرفت اليوم؟"), null);
  assert.equal(topicOf("how much on coffee today")!.key, "coffee");
  assert.equal(txMatches({ amount: 5, currency: null, note: "قهوة الصبح", category: "food" }, "قهوه"), true);
  assert.equal(txMatches({ amount: 5, currency: null, note: "تكسي", category: "transport" }, "قهوه"), false);
  assert.equal(
    moneyAnswer("ar", "today", false, [{ amount: 25, currency: null, note: "قهوة", category: "food" }], "القهوة"),
    "صرفت على القهوة اليوم 25 درهم، على مرة وحدة.",
  );
});

test("tasks answer", () => {
  assert.equal(tasksAnswer("ar", 3, 1), "باقي عليك 3 مهام، وخلّصت وحدة اليوم.");
  assert.equal(tasksAnswer("ar", 0, 0), "ما باقي عليك ولا مهمة.");
  assert.equal(tasksAnswer("en", 2, 0), "2 tasks left.");
});

test("expense categories show in the user's language", async () => {
  const { catName } = await import("../lib/askIntent.ts");
  assert.equal(catName("food", "ar"), "أكل");
  assert.equal(catName("transport", "ar"), "مواصلات");
  assert.equal(catName("health", "en"), "health");
  assert.equal(catName("something", "ar"), "something");
  assert.equal(txLine({ amount: 12, currency: null, note: null, category: "transport" }, "ar"), "12 درهم · مواصلات");
  assert.equal(txMatches({ amount: 12, currency: null, note: null, category: "food" }, "اكل"), true);
});

test("promise questions ask for open tasks", () => {
  assert.equal(detectAsk("What did I promise and not do?").kind, "open");
  assert.equal(detectAsk("شو وعدت وما عملت؟").kind, "open");
  assert.equal(detectAsk("شو باقي علي اليوم؟").kind, "tasks");
  assert.equal(openAnswer("en", 1), "1 thing you said you'd do is still open:");
});
