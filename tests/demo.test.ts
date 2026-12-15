// اختبار بيانات الديمو: لازم يظهر التغيّر عن أول أسبوعين بشكل واضح وثابت، حتى يراه المحكّمون.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateCycleData, generateDemoData, demoDrift, seededRandom, DEMO_SEED, DEMO_CUT_SEED } from "../lib/simulateData.ts";
import { detectMarkersByRules } from "../lib/markers.ts";
import { buildClinical, isCoherentDecline, VERDICT_KEYS, SPEECH_MIN, type ClinicalInput } from "../lib/clinical.ts";
import type { SimData } from "../lib/simulateData.ts";

/** بيانات الديمو إلى مدخلات التقرير، مع فحوص الكلام */
const toInput = (d: SimData): ClinicalInput => ({
  checkIns: d.checkIns,
  entries: d.entries,
  transactions: d.transactions,
  focus: d.focusChecks,
  speech: d.speechChecks.map((x) => ({ dayIndex: x.dayIndex, kinds: x.markers.map((m) => m.kind) })),
});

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
    const c = buildClinical(toInput(d));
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

test("loaded demo always tells one story: nothing improves, reaction gets worse", () => {
  const runs = 200;
  for (let i = 0; i < runs; i++) {
    const rand = seeded(1000 + i);
    const { data: d } = generateDemoData(
      { cycleId: "demo", startedAt: new Date(Date.UTC(2026, 0, 1, 4)), days: 30, withBreathing: false, rand },
      (x) => isCoherentDecline(buildClinical(toInput(x))),
    );
    const c = buildClinical(toInput(d));
    assert.ok(isCoherentDecline(c), `run ${i} not coherent`);
    assert.ok(c.worse.includes("reaction"));
    assert.ok(c.worse.length >= 3);
    assert.ok(c.worse.includes("speech"), `run ${i}: speech markers did not rise`);
    assert.ok(c.notes.voiceShare.enough, `run ${i}: voice share has too few data`);
    // عيّنة كافية بالفترتين، وتكرار القصة يبين بآخر أسبوع
    assert.ok(c.speech.any.enough, `run ${i}: speech sample too small`);
    assert.ok(c.speech.sentencesRecent >= SPEECH_MIN, `run ${i}: only ${c.speech.sentencesRecent} recent sentences`);
    assert.ok(c.speech.counts.byKind.repeat.recent >= 2, `run ${i}: no repeated story in the last week`);
    // الرسم اليومي نسبة، مش نعم أو لا: فيه قيم بين 0 و100 بآخر أسبوع
    assert.ok(
      c.daily.slice(-7).some((p) => p.markerShare !== null && p.markerShare > 0 && p.markerShare < 100),
      `run ${i}: daily chart is only 0 or 100`,
    );
    for (const k of VERDICT_KEYS) {
      const cmp = {
        activeRate: c.consistency.recentRate,
        taskRate: c.tasks.rate,
        itemsPerActive: c.cadence.itemsPerActiveDay,
        notesPerDay: c.notes.perDay,
        reaction: c.focus.reactionMs,
        variability: c.focus.variabilityMs,
        falseStarts: c.focus.falseStarts,
        speech: c.speech.any,
        voiceRate: c.voice.rate,
        voicePauses: c.voice.pausesPerMin,
        voiceFillers: c.voice.fillersPerMin,
      }[k];
      assert.equal(cmp.better, false, `run ${i}: ${k} improved`);
    }
  }
});

test("demo speech markers: rare in the first two weeks, clearly more in the last week, quotes are in the text", () => {
  for (let i = 0; i < 100; i++) {
    const d = generateCycleData({
      cycleId: "demo",
      startedAt: new Date(Date.UTC(2026, 0, 1, 4)),
      days: 30,
      withBreathing: false,
      rand: seeded(5000 + i),
    });
    for (const x of d.speechChecks) {
      if (x.entryIndex === null) {
        assert.equal(x.markers.length, 0);
        continue;
      }
      const e = d.entries[x.entryIndex];
      assert.equal(e.dayIndex, x.dayIndex);
      assert.equal(e.source, x.source);
      for (const m of x.markers) {
        assert.ok(e.text.includes(m.quote), `quote "${m.quote}" not in "${e.text}"`);
        if (m.kind !== "repeat") continue;
        // كل تكرار يحمل المرة الأولى، وهي موجودة فعلاً بيوم أبكر أو بنفس اليوم قبله، وغير معلّمة
        assert.ok(m.earlier, "repeat without the earlier telling");
        const firstDay = x.dayIndex - m.earlier.daysAgo;
        assert.ok(m.earlier.daysAgo >= 0 && m.earlier.daysAgo <= 2, `daysAgo ${m.earlier.daysAgo}`);
        const found = d.speechChecks.some(
          (y) =>
            y.dayIndex === firstDay && y.entryIndex !== null && y.entryIndex < x.entryIndex! &&
            y.markers.length === 0 && d.entries[y.entryIndex].text === m.earlier!.quote,
        );
        assert.ok(found, `earlier telling not found on day ${firstDay}: "${m.earlier.quote}"`);
      }
    }
  }
});

test("fixed demo: every press shows the same moderate patient", () => {
  const make = (withBreathing: boolean, start: number) =>
    generateDemoData(
      {
        cycleId: "demo", startedAt: new Date(start), days: 30, withBreathing,
        rand: seededRandom(DEMO_SEED), cutRand: seededRandom(DEMO_CUT_SEED),
      },
      (x) => isCoherentDecline(buildClinical(toInput(x))),
    );
  const a = make(true, Date.UTC(2026, 10, 16, 4));
  const b = make(false, Date.UTC(2026, 11, 20, 9));
  assert.equal(a.tries, 1);
  // نفس الجمل والأرقام مهما كان يوم الكبسة أو الخطة
  assert.deepEqual(a.data.entries.map((e) => [e.dayIndex, e.text, e.done]), b.data.entries.map((e) => [e.dayIndex, e.text, e.done]));
  const c = buildClinical(toInput(a.data));
  assert.ok(isCoherentDecline(c));
  const sp = c.speech.any;
  // تغيّر معتدل وواضح، مش مبالغ
  assert.ok(sp.baseline! <= 5 && sp.recent! >= 12 && sp.recent! <= 30, `markers ${sp.baseline} -> ${sp.recent}`);
  assert.ok(c.speech.counts.byKind.repeat.recent >= 2);
  // كل العلامات الأربع تظهر بآخر أسبوع، و"يقطع الجملة بنصها" نادرة بالبداية
  for (const k of ["repeat", "wordFinding", "timeConfusion", "trailing"] as const) {
    assert.ok(c.speech.counts.byKind[k].recent >= 1, `${k} missing in the last week`);
  }
  assert.ok(c.speech.counts.byKind.trailing.recent >= 2, "cut-off sentences in the last week");
  assert.ok(c.speech.counts.byKind.trailing.baseline <= 1, "cut-off sentences rare at the start");
  // جمل الديمو المقطوعة تلتقطها القواعد الاحتياطية أيضاً، مش بس العلامة المحفوظة
  for (const s of a.data.speechChecks) {
    if (!s.markers.some((m) => m.kind === "trailing")) continue;
    const text = a.data.entries[s.entryIndex!].text;
    assert.ok(detectMarkersByRules(text, []).some((m) => m.kind === "trailing"), `rules miss: ${text}`);
  }
  assert.ok(c.speech.sentencesRecent >= 20);
  assert.ok(c.tasks.rate.recent! >= 25 && c.tasks.rate.recent! <= 55, `tasks ${c.tasks.rate.recent}`);
  assert.ok(c.consistency.recentRate.recent! >= 57, `active ${c.consistency.recentRate.recent}`);
  assert.ok(c.focus.reactionMs.change! >= 12 && c.focus.reactionMs.change! <= 25);
  assert.ok(c.worse.length >= 5 && c.worse.length <= 7, `worse ${c.worse.length}`);
});
