import { test } from "node:test";
import assert from "node:assert/strict";
import { computeMonthly, specialistLines, patternLines, compare, reportHash, isStressNote, topicsOf } from "../lib/monthly.ts";

const NOW = new Date("2026-12-27T08:00:00Z");
const DAY = 86400000;
const at = (daysAgo: number, uaeHour: number) => {
  const d = new Date(NOW.getTime() - daysAgo * DAY);
  const midnightUae = Math.floor((d.getTime() + 4 * 3600000) / DAY) * DAY - 4 * 3600000;
  return new Date(midnightUae + uaeHour * 3600000);
};

function build() {
  const entries = [];
  // الشهر الماضي: نوم 23:00 → 7:00، مهام أكتر منجزة
  for (let d = 35; d <= 55; d++) {
    entries.push({ text: "Going to sleep now", kind: "note", done: false, createdAt: at(d, 23) });
    entries.push({ text: "Just woke up, making coffee", kind: "note", done: false, createdAt: at(d - 1, 7) });
    entries.push({ text: "Call the supplier", kind: "task", done: d % 5 !== 0, createdAt: at(d, 10) });
  }
  // هالشهر: نوم 1:00 → 7:00، ضغط مادي
  for (let d = 2; d <= 20; d++) {
    entries.push({ text: "فايت نام", kind: "note", done: false, createdAt: at(d, 25) });
    entries.push({ text: "هلق فقت عم اعمل القهوة", kind: "note", done: false, createdAt: at(d - 1, 7.5) });
    entries.push({ text: "Send the report", kind: "task", done: d % 2 === 0, createdAt: at(d, 10) });
    if (d % 3 === 0) entries.push({ text: "متضايق، ما في مصاري والدفعة متأخرة", kind: "note", done: false, createdAt: at(d, 15) });
  }
  const speech = [];
  for (let i = 0; i < 40; i++) speech.push({ mood: i % 10 === 0 ? "stressed" : "calm", markers: 0, createdAt: at(40 + (i % 15), 12) });
  for (let i = 0; i < 40; i++) speech.push({ mood: i % 4 === 0 ? "stressed" : "calm", markers: i % 10 === 0 ? 1 : 0, createdAt: at(2 + (i % 15), 12) });
  return computeMonthly({ entries, transactions: [], speech, life: [{ kind: "person", name: "Majed", wish: false, createdAt: at(5, 12) }] }, NOW);
}

test("month vs month: sleep later and shorter, more stress, money topic", () => {
  const m = build();
  assert.equal(m.current.sleep.enough, true);
  assert.ok((m.current.sleep.avgHours as number) < (m.previous.sleep.avgHours as number));
  assert.equal(m.current.stress.money > 0, true);
  const ar = specialistLines(m, "ar").join("\n");
  assert.match(ar, /أعلى من الشهر الماضي/);
  assert.match(ar, /مادي/);
  assert.match(ar, /أتأخر/);
  assert.deepEqual(m.current.added.people, ["Majed"]);
  // كل سطر عليه مصدره، والسطر الأخير "هذا مو تشخيص"
  const lines = specialistLines(m, "ar");
  assert.equal(lines[lines.length - 1], "هذا مو تشخيص.");
  assert.ok(lines.slice(0, -1).every((l) => l.startsWith("من ملاحظاتك · ") || l.startsWith("استنتاج · ")));
  assert.ok(lines.some((l) => l.startsWith("استنتاج · علامات الضغط")));
  assert.ok(lines.some((l) => l.startsWith("من ملاحظاتك · المهام")));
});

test("specialist lines carry no user words or names", () => {
  const m = build();
  const en = specialistLines(m, "en").join("\n");
  assert.doesNotMatch(en, /Majed|supplier|report|coffee|مصاري/i);
});

test("not enough sleep data says so", () => {
  const m = computeMonthly({ entries: [], transactions: [], speech: [], life: [] }, NOW);
  assert.match(patternLines(m, "ar").join("\n"), /ما في بيانات كفاية/);
});

test("helpers", () => {
  assert.equal(compare(10, 10), "same");
  assert.equal(compare(20, 10), "up");
  assert.equal(compare(null, 10), "na");
  assert.equal(reportHash(["a"]), reportHash(["a"]));
  assert.notEqual(reportHash(["a"]), reportHash(["b"]));
  assert.ok(isStressNote("I'm worried about rent"));
  assert.deepEqual(topicsOf("worried about rent and my boss"), ["money", "work"]);
});
