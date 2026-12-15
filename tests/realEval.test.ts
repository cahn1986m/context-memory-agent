// فحص الدقة على كلام حقيقي: المطابقة بين التسجيلات وأسطر النص، والحساب.
import { test } from "node:test";
import assert from "node:assert/strict";
import { REAL_SCRIPT, alignRecordings, scoreReal, similarity, MATCH_MIN, buildRecordings, type Recording } from "../lib/realEval.ts";

// تفريغ "حقيقي" تقريبي: حروف صغيرة، بلا ترقيم، وكلمة ناقصة أحياناً
const heard = (s: string, drop = false) =>
  s.toLowerCase().replace(/[.,?!]/g, "").split(" ").filter((_, i) => !(drop && i === 1)).join(" ");

test("script: 32 lines, 4 of each sign, 16 normal, and every repeat comes after its first telling", () => {
  assert.equal(REAL_SCRIPT.length, 32);
  for (const k of ["repeat", "wordFinding", "timeConfusion", "trailing"] as const) {
    assert.equal(REAL_SCRIPT.filter((l) => l.expect.includes(k)).length, 4, k);
  }
  assert.equal(REAL_SCRIPT.filter((l) => !l.expect.length).length, 16);
  REAL_SCRIPT.forEach((l, i) => assert.equal(l.n, i + 1));
  for (const l of REAL_SCRIPT.filter((x) => x.expect.includes("repeat"))) {
    const firstIdx = REAL_SCRIPT.findIndex((x) => x.n < l.n && similarity(x.text, l.text) >= 0.3);
    assert.ok(firstIdx >= 0, `repeat ${l.n} has an earlier telling`);
  }
});

test("align: every recording finds its own line, also with small transcription changes", () => {
  const recs: Recording[] = REAL_SCRIPT.map((l, i) => ({ text: heard(l.text, i % 3 === 0), got: [], method: "claude", source: "voice" }));
  const m = alignRecordings(REAL_SCRIPT, recs);
  assert.deepEqual(m, REAL_SCRIPT.map((_, i) => i));
});

test("align: a skipped line stays unmatched, and an unrelated extra note is not counted", () => {
  const recs: Recording[] = REAL_SCRIPT.filter((l) => l.n !== 11).map((l) => ({ text: l.text, got: [], method: "claude", source: "voice" }));
  recs.splice(5, 0, { text: "testing one two three microphone", got: [], method: "claude", source: "voice" });
  const s = scoreReal(REAL_SCRIPT, recs);
  assert.equal(s.recorded, 31);
  assert.equal(s.extra, 1);
  assert.equal(s.results.find((r) => r.n === 11)?.got, null);
});

test("score: perfect answers give full marks; a false alarm and a miss are counted", () => {
  const recs: Recording[] = REAL_SCRIPT.map((l) => ({ text: l.text, got: [...l.expect], method: "claude", source: "voice" }));
  let s = scoreReal(REAL_SCRIPT, recs);
  assert.equal(s.exact, 32);
  assert.equal(s.caught, 16);
  assert.equal(s.falseAlarmLines, 0);
  recs[17].got = ["repeat"]; // السطر 18: تذكير روتيني مُعاد
  recs[21].got = []; // السطر 22: جملة مقطوعة فاتت
  s = scoreReal(REAL_SCRIPT, recs);
  assert.equal(s.exact, 30);
  assert.equal(s.falseAlarmLines, 1);
  assert.equal(s.caught, 15);
  assert.deepEqual(s.perKind.repeat, { tp: 4, fp: 1, fn: 0 });
  assert.deepEqual(s.perKind.trailing, { tp: 3, fp: 0, fn: 1 });
});

test("similarity: only the intended pairs (first telling and retelling, same question, same reminder) look alike", () => {
  const pairs: string[] = [];
  for (const a of REAL_SCRIPT)
    for (const b of REAL_SCRIPT) if (a.n < b.n && similarity(a.text, b.text) >= MATCH_MIN) pairs.push(`${a.n}-${b.n}`);
  // الترتيب هو الذي يفرّق بين هذه الأزواج عند المطابقة
  assert.deepEqual(pairs.sort(), ["11-26", "14-18", "16-23", "2-11", "2-26", "6-27", "8-19"].sort());
});

test("buildRecordings: a note glued to the next recording is ignored, quotes from the raw speech are used", () => {
  const t = (s: number) => s * 1000;
  const checks = [
    { at: t(10), method: "claude", source: "voice", kinds: [], quotes: [] },
    { at: t(20), method: "claude", source: "voice", kinds: [], quotes: [] },
    { at: t(30), method: "claude", source: "voice", kinds: ["repeat" as const], quotes: ["Remind me to take my medicine at nine tonight"] },
  ];
  const entries = [
    { at: t(9), text: "Went for a walk by the beach with my wife" },
    { at: t(19), text: "Went for a walk by the beach with my wife" }, // نص التسجيل السابق ملصوق
    { at: t(19.5), text: "Remind me to take my medicine at 9 tonight" },
    { at: t(29), text: "Went for a walk by the beach with my wife" },
    { at: t(29.5), text: "Remind me to take my medicine at 9 tonight" },
  ];
  const recs = buildRecordings(checks, entries);
  assert.match(recs[0].text, /walk/);
  assert.match(recs[1].text, /medicine/);
  assert.doesNotMatch(recs[1].text, /walk/);
  assert.equal(recs[2].text, "Remind me to take my medicine at nine tonight");
  const s = scoreReal(REAL_SCRIPT.slice(11, 18), recs);
  assert.equal(s.recorded, 3);
});
