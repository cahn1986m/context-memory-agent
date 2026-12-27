// الرد الفوري بعد الملاحظة
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildReply } from "../lib/reply.ts";

const base = { tasks: [], notes: 0, expenses: [], incomes: [], todaySpendAed: 0 };

test("task with a reminder time and today's spending", () => {
  assert.equal(
    buildReply({ ...base, lang: "ar", tasks: [{ text: "اتصل بأمي", when: "بكرا الساعة 9:00 الصبح" }], todaySpendAed: 85 }),
    "رح ذكّرك بكرا الساعة 9:00 الصبح. صرفت اليوم 85 درهم.",
  );
});

test("expense only", () => {
  assert.equal(
    buildReply({ ...base, lang: "ar", expenses: [{ amount: 25, currency: null }], todaySpendAed: 110 }),
    "سجّلت مصروف 25 درهم. صرفت اليوم 110 درهم.",
  );
  assert.equal(
    buildReply({ ...base, lang: "en", expenses: [{ amount: 12.5, currency: "AED" }], todaySpendAed: 12.5 }),
    "Saved an expense of 12.5 AED. Spent today: 12.5 AED.",
  );
});

test("note only and plan for tomorrow", () => {
  assert.equal(buildReply({ ...base, lang: "ar", notes: 1 }), "سجّلت ملاحظتك.");
  assert.equal(
    buildReply({
      ...base,
      lang: "ar",
      forTomorrow: true,
      tasks: [
        { text: "السوق", when: null },
        { text: "الدكتور", when: "بكرا الساعة 5:00 العصر" },
        { text: "الغسيل", when: null },
      ],
    }),
    "تمام، خطة بكرا فيها 3 مهام، وبتلاقيها بخطة الصبح. رح ذكّرك بكرا الساعة 5:00 العصر.",
  );
  assert.equal(buildReply({ ...base, lang: "ar", tasks: [{ text: "a", when: null }, { text: "b", when: null }] }), "سجّلت مهمتين.");
});

test("two tasks at the same time give one reminder line", () => {
  const r = buildReply({ lang: "en", tasks: [{ text: "a", when: "tomorrow at 10:00 am" }, { text: "b", when: "tomorrow at 10:00 am" }], notes: 0, expenses: [], incomes: [], todaySpendAed: 0 });
  assert.equal(r, "I'll remind you of 2 tasks tomorrow at 10:00 am.");
  const ar = buildReply({ lang: "ar", tasks: [{ text: "a", when: "بكرا الساعة 10:00 الصبح" }, { text: "b", when: "بكرا الساعة 10:00 الصبح" }], notes: 0, expenses: [], incomes: [], todaySpendAed: 0 });
  assert.equal(ar, "رح ذكّرك بمهمتين بكرا الساعة 10:00 الصبح.");
});

test("done: ticked task is named, unclear lists open tasks", () => {
  const base = { lang: "ar" as const, tasks: [], notes: 1, expenses: [], incomes: [], todaySpendAed: 0 };
  assert.equal(buildReply({ ...base, done: ["فحص نظر"] }), 'علّمت "فحص نظر" إنها خلصت.');
  assert.equal(
    buildReply({ ...base, done: [], openLeft: ["تجهيز الغدا", "دفع 105"] }),
    "ما عرفت أي مهمة خلصت. لسا مفتوح: تجهيز الغدا، دفع 105.",
  );
  assert.equal(buildReply({ ...base, openLeft: [] }), "ما في مهام مفتوحة عندك.");
});
