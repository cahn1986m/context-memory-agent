import { test } from "node:test";
import assert from "node:assert/strict";
import { sleepEventOf, nightsFrom, summarizeSleep, clockFromBedMin } from "../lib/sleep.ts";

// وقت الإمارات = UTC+4
const uae = (iso: string) => new Date(new Date(iso + "Z").getTime() - 4 * 3600_000);

test("detects bedtime and wake notes in Levantine and English", () => {
  assert.equal(sleepEventOf("انا فايت نام"), "bed");
  assert.equal(sleepEventOf("خلص رح نام هلق"), "bed");
  assert.equal(sleepEventOf("Going to sleep now"), "bed");
  assert.equal(sleepEventOf("هلق فقت عم اعمل القهوة"), "wake");
  assert.equal(sleepEventOf("عم اعمل القهوة"), "wake");
  assert.equal(sleepEventOf("Just woke up, making coffee"), "wake");
  assert.equal(sleepEventOf("صرفت 20 درهم"), null);
});

test("pairs nights, ignores lone notes, never guesses", () => {
  const nights = nightsFrom([
    { type: "bed", at: uae("2026-12-01T23:30:00") },
    { type: "wake", at: uae("2026-12-02T07:00:00") },
    { type: "wake", at: uae("2026-12-03T07:00:00") }, // صحيان بلا نوم قبله
    { type: "bed", at: uae("2026-12-03T14:00:00") }, // قيلولة الظهر ما بتنحسب
    { type: "bed", at: uae("2026-12-04T01:00:00") },
    { type: "wake", at: uae("2026-12-04T06:00:00") },
  ]);
  assert.equal(nights.length, 2);
  assert.equal(nights[0].hours, 7.5);
  assert.equal(nights[1].hours, 5);
});

test("summary needs 5 nights", () => {
  const few = summarizeSleep([]);
  assert.equal(few.enough, false);
  const mk = (d: number) => ({ bed: uae(`2026-12-${String(d).padStart(2, "0")}T23:00:00`), wake: uae(`2026-12-${String(d + 1).padStart(2, "0")}T07:00:00`), hours: 8 });
  const s = summarizeSleep([1, 2, 3, 4, 5].map(mk));
  assert.equal(s.enough, true);
  assert.equal(s.avgHours, 8);
  assert.equal(clockFromBedMin(s.avgBedMin!), "23:00");
});
