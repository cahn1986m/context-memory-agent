// اختبارات حساب الاتجاه: أول أسبوعين (المرجع) مقابل آخر 7 أيام.
// تشغيل: npm test (يستخدم مشغّل الاختبارات المدمج في Node، بلا مكتبات إضافية)
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildClinical, compare, trendWindows, SPEECH_MIN, type ClinicalInput } from "../lib/clinical.ts";

const close = (a: number | null, b: number, eps = 1e-6) => {
  assert.notEqual(a, null);
  assert.ok(Math.abs((a as number) - b) < eps, `${a} != ${b}`);
};

test("compare: relative % change for counts and times", () => {
  close(compare(460, 400, "pct").change, 15);
  close(compare(300, 400, "pct").change, -25);
});

test("compare: percentage points for shares", () => {
  close(compare(60, 80, "pts").change, -20);
});

test("compare: no change when sample too small or baseline missing", () => {
  const few = compare(500, 400, "pct", 2, 10);
  assert.equal(few.change, null);
  assert.equal(few.enough, false);
  assert.equal(compare(500, null, "pct").change, null);
  assert.equal(compare(5, 0, "pct").change, null); // لا قسمة على صفر
});

test("trendWindows: status by day and baseline activity", () => {
  assert.equal(trendWindows(10, 10).status, "collecting");
  assert.equal(trendWindows(17, 10).status, "gap");
  assert.equal(trendWindows(30, 3).status, "sparse");
  const r = trendWindows(30, 10);
  assert.equal(r.status, "ready");
  assert.deepEqual(r.baseWin, [1, 14]);
  assert.deepEqual(r.recentWin, [24, 30]);
});

/** دورة اصطناعية: يومياً مهمتان وفحص تفاعل، مع قيم مختلفة حسب اليوم */
function cycle(days: number, reactionOf: (d: number) => number, doneOf: (d: number) => boolean): ClinicalInput {
  const input: ClinicalInput = { checkIns: [], entries: [], transactions: [], focus: [] };
  for (let day = 1; day <= days; day++) {
    input.checkIns.push({ dayIndex: day });
    for (let k = 0; k < 2; k++) {
      input.entries.push({
        dayIndex: day,
        kind: "task",
        done: doneOf(day) || k === 0,
        source: "text",
        createdAt: new Date(Date.UTC(2026, 0, day, 6 + k)),
      });
    }
    input.focus.push({ dayIndex: day, avgReactionMs: reactionOf(day), variabilityMs: 30, falseStarts: 0 });
  }
  return input;
}

test("buildClinical: last week compared with first two weeks", () => {
  // المرجع 400ms وإنجاز كامل، والأسبوع الأخير 460ms ونصف المهام فقط
  // الأيام 15–23 بقيم شاذة لتأكيد أنها لا تدخل في أي من الفترتين
  const c = buildClinical(
    cycle(
      30,
      (d) => (d <= 14 ? 400 : d >= 24 ? 460 : 9999),
      (d) => d <= 14,
    ),
  );
  assert.equal(c.status, "ready");
  assert.equal(c.hasBaseline, true);
  close(c.focus.reactionMs.baseline, 400);
  close(c.focus.reactionMs.recent, 460);
  close(c.focus.reactionMs.change, 15);
  close(c.tasks.rate.baseline, 100);
  close(c.tasks.rate.recent, 50);
  close(c.tasks.rate.change, -50);
  close(c.consistency.recentRate.change, 0); // نشط كل يوم بالفترتين
  assert.equal(c.focus.checksBaseline, 14);
  assert.equal(c.focus.checksRecent, 7);
  assert.ok(c.movedOver10.includes("reaction"));
  assert.ok(c.movedOver10.includes("taskRate"));
  assert.ok(!c.movedOver10.includes("activeRate"));
  assert.equal(c.daily.length, 30);
  assert.equal(c.daily[0].items, 2);
});

test("buildClinical: before day 21 shows no comparison, no fake numbers", () => {
  const c = buildClinical(cycle(18, () => 400, () => true));
  assert.equal(c.status, "gap");
  assert.equal(c.hasBaseline, false);
  assert.equal(c.focus.reactionMs.baseline, null);
  assert.equal(c.focus.reactionMs.change, null);
  assert.deepEqual(c.movedOver10, []);
  close(c.focus.reactionMs.recent, 400); // آخر 7 أيام تبقى ظاهرة
});

test("buildClinical: sparse first two weeks means no baseline", () => {
  const input = cycle(30, () => 400, () => true);
  // نمسح البنود من معظم أول أسبوعين: يبقى 3 أيام نشطة فقط
  input.entries = input.entries.filter((e) => e.dayIndex > 14 || e.dayIndex <= 3);
  const c = buildClinical(input);
  assert.equal(c.status, "sparse");
  assert.equal(c.tasks.rate.change, null);
});

test("compare: only the worse direction counts as worse", () => {
  const up = compare(460, 400, "pct", 7, 14, 3, { worseIf: "up" });
  assert.equal(up.worse, true);
  assert.equal(up.better, false);
  const down = compare(340, 400, "pct", 7, 14, 3, { worseIf: "up" });
  assert.equal(down.moved, true);
  assert.equal(down.worse, false);
  assert.equal(down.better, true);
  const noDir = compare(80, 50, "pts", 7, 14, 3);
  assert.equal(noDir.moved, true);
  assert.equal(noDir.worse, false);
  assert.equal(noDir.better, false);
});

test("compare: small baseline shows a plain difference, not -100%", () => {
  const c = compare(0, 0.4, "pct", 7, 14, 3, { worseIf: "down", absBelow: 1, absStep: 0.3 });
  assert.equal(c.unit, "abs");
  assert.ok(Math.abs((c.change ?? 0) + 0.4) < 1e-9);
  assert.equal(c.worse, true);
  const tiny = compare(0.3, 0.4, "pct", 7, 14, 3, { worseIf: "down", absBelow: 1, absStep: 0.3 });
  assert.equal(tiny.unit, "abs");
  assert.equal(tiny.moved, false);
});

test("buildClinical: memory markers in speech compared with the patient's own first two weeks", () => {
  const input = cycle(30, () => 400, () => true);
  // يومياً جملتان مفحوصتان: أول أسبوعين بلا علامات تقريباً، وآخر أسبوع نصف الجمل فيها علامة
  input.speech = [];
  for (let day = 1; day <= 30; day++) {
    input.speech.push({ dayIndex: day, kinds: day === 3 ? ["wordFinding"] : [] });
    input.speech.push({ dayIndex: day, kinds: day >= 24 ? ["repeat", "timeConfusion"] : [] });
  }
  const c = buildClinical(input);
  assert.equal(c.speech.sentencesBaseline, 28);
  assert.equal(c.speech.sentencesRecent, 14);
  close(c.speech.any.baseline, (1 / 28) * 100);
  close(c.speech.any.recent, 50);
  assert.equal(c.speech.any.unit, "pts");
  assert.equal(c.speech.any.worse, true);
  assert.equal(c.speech.byKind.repeat.worse, true);
  assert.equal(c.speech.byKind.trailing.moved, false);
  assert.ok(c.worse.includes("speech"));
  assert.equal(c.daily[25].markers, 1);
  close(c.daily[25].markerShare, 50);
  assert.deepEqual(c.speech.counts.any, { recent: 7, baseline: 1 });
  assert.deepEqual(c.speech.counts.byKind.repeat, { recent: 7, baseline: 0 });
});

test("buildClinical: too few checked sentences in the last week shows a small sample, not a change", () => {
  const input = cycle(30, () => 400, () => true);
  input.speech = [];
  for (let day = 1; day <= 30; day++) {
    // أول أسبوعين جملتان يومياً، وآخر أسبوع جملة كل يومين (أقل من الحد)
    if (day <= 23 || day % 2 === 0) input.speech.push({ dayIndex: day, kinds: day >= 24 ? ["repeat"] : [] });
    if (day <= 14) input.speech.push({ dayIndex: day, kinds: [] });
  }
  const c = buildClinical(input);
  assert.ok(c.speech.sentencesRecent < SPEECH_MIN);
  assert.equal(c.speech.any.enough, false);
  assert.equal(c.speech.any.change, null);
  assert.ok(!c.worse.includes("speech"));
  assert.equal(c.speech.counts.any.recent, c.speech.sentencesRecent);
});

test("buildClinical: no speech data means no speech change, not a fake zero", () => {
  const c = buildClinical(cycle(30, () => 400, () => true));
  assert.equal(c.speech.any.enough, false);
  assert.equal(c.speech.any.change, null);
  assert.ok(!c.worse.includes("speech"));
});
