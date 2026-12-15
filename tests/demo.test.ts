// اختبار بيانات الديمو: لازم يظهر التغيّر عن أول أسبوعين بشكل واضح وثابت، حتى يراه المحكّمون.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateCycleData, demoDrift } from "../lib/simulateData.ts";
import { buildClinical } from "../lib/clinical.ts";

/** مولّد أرقام عشوائية ببذرة ثابتة (mulberry32) لنتائج قابلة للتكرار */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("demoDrift: first two weeks untouched, full change by the last day", () => {
  for (let d = 1; d <= 17; d++) assert.equal(demoDrift(d, 30), 0);
  assert.equal(demoDrift(30, 30), 1);
  assert.ok(demoDrift(24, 30) > 0 && demoDrift(24, 30) < 1);
});

test("demo cycles show a visible change from the patient's baseline", () => {
  const runs = 200;
  let reactionMoved = 0;
  let anyMoved = 0;
  const reaction: number[] = [];
  for (let i = 0; i < runs; i++) {
    const d = generateCycleData({
      cycleId: "demo",
      startedAt: new Date(Date.UTC(2026, 0, 1, 4)),
      days: 30,
      withBreathing: false,
      rand: seeded(i + 1),
    });
    const c = buildClinical({ checkIns: d.checkIns, entries: d.entries, transactions: d.transactions, focus: d.focusChecks });
    assert.equal(c.status, "ready");
    if (c.movedOver10.includes("reaction")) reactionMoved++;
    if (c.movedOver10.length >= 2) anyMoved++;
    reaction.push(c.focus.reactionMs.change ?? 0);
  }
  reaction.sort((a, b) => a - b);
  const median = reaction[Math.floor(runs / 2)];
  assert.ok(reactionMoved / runs >= 0.9, `reaction moved in only ${reactionMoved}/${runs}`);
  assert.ok(anyMoved / runs >= 0.95, `2+ indicators moved in only ${anyMoved}/${runs}`);
  assert.ok(median > 12 && median < 30, `median reaction change ${median}% looks off`);
});
