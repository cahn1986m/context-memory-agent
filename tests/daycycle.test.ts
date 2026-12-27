// دورة اليوم: خطة الصبح وسؤال المسا
import { test } from "node:test";
import assert from "node:assert/strict";
import { todayPlan, dayTally, eveningMessage, morningMessage, planSpeech } from "../lib/daycycle.ts";

const T = (s: string) => new Date(`${s}+04:00`);
const NOW = T("2026-12-17T10:00:00");
const task = (id: string, o: Partial<{ done: boolean; remindAt: Date | null; createdAt: Date }>) => ({
  id,
  text: id,
  done: false,
  remindAt: null,
  createdAt: T("2026-12-16T21:30:00"),
  ...o,
});

test("today's plan: timed today first, then untimed, no future or done", () => {
  const plan = todayPlan(
    [
      task("untimed", {}),
      task("noon", { remindAt: T("2026-12-17T12:00:00") }),
      task("nine", { remindAt: T("2026-12-17T09:00:00") }),
      task("friday", { remindAt: T("2026-12-19T09:00:00") }),
      task("finished", { done: true }),
    ],
    NOW,
  );
  assert.deepEqual(plan.map((t) => t.id), ["nine", "noon", "untimed"]);
});

test("evening tally counts tasks added or due today", () => {
  const EVE = T("2026-12-17T20:00:00");
  const tally = dayTally(
    [
      task("old", {}),
      task("a", { createdAt: T("2026-12-17T09:00:00"), done: true }),
      task("b", { createdAt: T("2026-12-17T11:00:00") }),
      task("c", { remindAt: T("2026-12-17T12:00:00"), done: true }),
    ],
    EVE,
  );
  assert.deepEqual(tally, { total: 3, done: 2 });
  assert.equal(
    eveningMessage("ar", tally, 120).body,
    "خلّصت 2 من 3 مهام وصرفت 120 درهم اليوم. شو خطتك لبكرا؟ قولها بصوتك وأنا برتّبها مهام وتذكيرات.",
  );
  assert.equal(eveningMessage("ar", { total: 0, done: 0 }, 0).body, "شو خطتك لبكرا؟ قولها بصوتك وأنا برتّبها مهام وتذكيرات.");
});

test("morning message and spoken plan", () => {
  assert.equal(
    morningMessage("ar", [{ text: "اتصل بأمي", when: "اليوم الساعة 12:00 الظهر" }, { text: "السوق", when: null }]).body,
    "صباح الخير. عندك مهمتين اليوم. أولها: اتصل بأمي (اليوم الساعة 12:00 الظهر). افتح لتسمع خطتك.",
  );
  assert.equal(
    planSpeech("ar", [{ text: "اتصل بأمي", when: "الساعة 12:00 الظهر" }, { text: "السوق", when: null }], 40),
    "خطة اليوم. عندك مهمتين. أولاً: اتصل بأمي، الساعة 12:00 الظهر. بعدها: السوق. صرفت اليوم 40 درهم.",
  );
});

test("todayPlan shows a repeated task once", () => {
  const now = new Date("2026-12-27T08:00:00Z");
  const mk = (id: string, text: string, h: number) => ({ id, text, done: false, remindAt: null, createdAt: new Date(now.getTime() - h * 3600_000) });
  const plan = todayPlan([mk("a", "Pay the electricity bill", 50), mk("b", "pay the electricity bill.", 40), mk("c", "Call Fadi", 30)], now);
  assert.deepEqual(plan.map((t) => t.id), ["a", "c"]);
});
