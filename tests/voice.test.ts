// قياس الصوت: قراءة رد Gemini بأمان، وأرقام صوت الديمو الثابتة تحكي تغيّراً معتدلاً
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGemini, countWords } from "../lib/voice.ts";
import {
  generateDemoData, addDemoVoice, seededRandom, DEMO_SEED, DEMO_CUT_SEED, DEMO_VOICE_SEED, type SimData,
} from "../lib/simulateData.ts";
import { buildClinical, isCoherentDecline, VERDICT_KEYS, type ClinicalInput } from "../lib/clinical.ts";

const toInput = (d: SimData): ClinicalInput => ({
  checkIns: d.checkIns,
  entries: d.entries,
  transactions: d.transactions,
  focus: d.focusChecks,
  speech: d.speechChecks.map((x) => ({ dayIndex: x.dayIndex, kinds: x.markers.map((m) => m.kind) })),
  voice: d.voiceChecks,
});

test("countWords counts English and Arabic words", () => {
  assert.equal(countWords("I went to the, to the shop"), 7);
  assert.equal(countWords("رحت عالسوق اليوم"), 3);
});

test("parseGemini reads pauses and keeps only gaps of 1 s or more", () => {
  const m = parseGemini(
    '{"usable":true,"speech_seconds":6.2,"pauses":[1.4,0.6,2.1],"filled_pauses":2,"restarts":1,"note":"Slow start"}',
    12,
    7,
  );
  assert.ok(m);
  assert.equal(m.pauses, 2);
  assert.equal(m.longestPauseSec, 2.1);
  assert.equal(m.pauseSec, 3.5);
  assert.equal(m.fillers, 2);
  assert.equal(m.seconds, 6.2);
  assert.equal(m.note, "Slow start");
});

test("parseGemini rejects unusable or broken answers", () => {
  assert.equal(parseGemini('{"usable":false}', 10, 5), null);
  assert.equal(parseGemini("not json", 10, 5), null);
  // كلمتين بس: قصير كتير
  assert.equal(parseGemini('{"usable":true,"speech_seconds":3,"pauses":[]}', 2, 3), null);
  // مدة الكلام أطول من الملف: تُقص لمدة الملف
  const m = parseGemini('{"usable":true,"speech_seconds":90,"pauses":[]}', 10, 4);
  assert.equal(m?.seconds, 4);
  // بلا مدة كلام: تُؤخذ مدة الملف
  assert.equal(parseGemini('```json\n{"usable":true,"pauses":[]}\n```', 10, 5)?.seconds, 5);
});

test("fixed demo voice: same numbers every press, moderate slowdown, all three voice indicators worse", () => {
  const make = (start: number) => {
    const { data } = generateDemoData(
      {
        cycleId: "demo", startedAt: new Date(start), days: 30, withBreathing: true,
        rand: seededRandom(DEMO_SEED), cutRand: seededRandom(DEMO_CUT_SEED),
      },
      (x) => isCoherentDecline(buildClinical(toInput(x))),
    );
    return addDemoVoice(data, 30, seededRandom(DEMO_VOICE_SEED));
  };
  const a = make(Date.UTC(2026, 10, 16, 4));
  const b = make(Date.UTC(2026, 11, 20, 9));
  assert.deepEqual(a.voiceChecks, b.voiceChecks);
  // صوت لكل جملة مسجّلة بالصوت، مربوط بجملتها
  const voiced = a.entries.filter((e) => e.source === "voice").length;
  assert.equal(a.voiceChecks!.length, voiced);
  for (const v of a.voiceChecks!) assert.equal(a.entries[v.entryIndex].source, "voice");

  const c = buildClinical(toInput(a));
  assert.ok(isCoherentDecline(c));
  const r = c.voice.rate;
  assert.ok(r.baseline! > 120 && r.baseline! < 145, `rate baseline ${r.baseline}`);
  assert.ok(r.change! <= -12 && r.change! >= -25, `rate change ${r.change}`);
  assert.ok(c.worse.includes("voiceRate") && c.worse.includes("voicePauses") && c.worse.includes("voiceFillers"));
  assert.equal(c.voice.longestPause.better, false);
  assert.ok(c.voice.clipsRecent >= 15);
  assert.equal(VERDICT_KEYS.length, 11);
  assert.ok(c.worse.length >= 8 && c.worse.length <= 10, `worse ${c.worse.length}`);
});

test("no voice data: voice indicators stay out of the verdict", () => {
  const { data } = generateDemoData(
    { cycleId: "demo", startedAt: new Date(Date.UTC(2026, 0, 1, 4)), days: 30, withBreathing: false, rand: seededRandom(DEMO_SEED), cutRand: seededRandom(DEMO_CUT_SEED) },
    () => true,
  );
  const c = buildClinical(toInput(data));
  assert.equal(c.voice.rate.enough, false);
  assert.ok(!c.worse.some((k) => k.startsWith("voice")));
});
