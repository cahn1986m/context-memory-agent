// قياس الصوت: الأرقام من توقيت كلمات ElevenLabs، وأرقام صوت الديمو الثابتة تحكي تغيّراً معتدلاً
import { test } from "node:test";
import assert from "node:assert/strict";
import { measureFromWords, countWords, isFiller, type SttWord } from "../lib/voice.ts";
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

/** يبني كلمات بتوقيت: كل عنصر [نص، بداية، نهاية] */
const W = (xs: [string, number, number][]): SttWord[] => {
  const out: SttWord[] = [];
  xs.forEach(([text, start, end], i) => {
    if (i > 0) out.push({ text: " ", start: xs[i - 1][2], end: start, type: "spacing" });
    out.push({ text, start, end, type: "word" });
  });
  return out;
};

test("word timings: pauses of 1 s or more, fillers left out of the word count", () => {
  const m = measureFromWords(
    W([
      ["I", 0.2, 0.4],
      ["went", 0.5, 0.8],
      ["um", 2.0, 2.3], // وقفة 1.2 ث قبلها
      ["to", 2.4, 2.5],
      ["the", 4.6, 4.8], // وقفة 2.1 ث
      ["shop", 4.9, 5.4],
    ]),
  );
  assert.ok(m);
  assert.equal(m.words, 5);
  assert.equal(m.fillers, 1);
  assert.equal(m.pauses, 2);
  assert.equal(m.longestPauseSec, 2.1);
  assert.equal(m.pauseSec, 3.3);
  assert.equal(m.seconds, 5.2);
  assert.equal(m.note, null);
});

test("word timings: restarts count a repeated word or a repeated pair", () => {
  const m = measureFromWords(
    W([
      ["I", 0, 0.2], ["went", 0.3, 0.5], ["to", 0.6, 0.7], ["the,", 0.8, 0.9], ["to", 1.0, 1.1], ["the", 1.2, 1.3],
      ["shop", 1.4, 1.8], ["shop", 1.9, 2.3], ["today", 2.4, 2.9],
    ]),
  );
  assert.equal(m?.restarts, 2);
});

test("word timings: too short or empty answers give no measure", () => {
  assert.equal(measureFromWords(null), null);
  assert.equal(measureFromWords([]), null);
  assert.equal(measureFromWords(W([["um", 0, 0.5], ["yes", 0.6, 1], ["ok", 1.2, 2]])), null);
  assert.equal(measureFromWords(W([["one", 0, 0.3], ["two", 0.4, 0.6], ["three", 0.7, 1.0]])), null);
  // audio events and broken timings are ignored
  const m = measureFromWords([
    { text: "(laughs)", start: 0, end: 1, type: "audio_event" },
    ...W([["رحت", 1, 1.4], ["عالسوق", 1.5, 2.1], ["اليوم", 2.2, 2.8], ["الصبح", 2.9, 3.5]]),
    { text: "x", start: NaN, end: 4, type: "word" },
  ]);
  assert.equal(m?.words, 4);
  assert.equal(m?.seconds, 2.5);
});

test("fillers: English and drawn-out Arabic sounds, but not the Arabic 'yes'", () => {
  for (const f of ["um", "Umm,", "uh", "erm", "hmm", "إممم", "اممم", "آآآ", "أأأ"]) assert.ok(isFiller(f), f);
  for (const w of ["آه", "اه", "ام", "مع", "the", "a", "I", "am"]) assert.ok(!isFiller(w), w);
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
  assert.equal(c.voice.pauseLength.better, false);
  assert.ok(c.voice.clipsRecent >= 15);
  // الديمو تسجيلات قصيرة، لكن مجموع كل فترة فوق دقيقة كلام
  assert.ok(c.voice.secondsRecent >= 60 && c.voice.secondsBaseline >= 60);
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

test("voice is judged on weekly totals: short clips skipped, under a minute of speech = small sample", () => {
  const clip = (dayIndex: number, seconds: number, words: number) => ({
    dayIndex, seconds, words, pauses: 0, pauseSec: 0, longestPauseSec: 0, fillers: 0,
  });
  const base: ClinicalInput = {
    checkIns: [],
    entries: Array.from({ length: 30 }, (_, i) => ({
      dayIndex: i + 1, kind: "note", done: false, source: "voice", createdAt: new Date(Date.UTC(2026, 0, i + 1, 8)),
    })),
    transactions: [], focus: [], speech: [], voice: [],
  };
  // أول أسبوعين: 20 تسجيل × 6 ثوانٍ = دقيقتين. آخر أسبوع: تسجيلة وحدة 8 ثوانٍ بطيئة جداً
  const first = Array.from({ length: 20 }, (_, i) => clip(1 + (i % 14), 6, 13));
  const one = buildClinical({ ...base, voice: [...first, clip(28, 8, 6)] });
  assert.equal(one.voice.rate.enough, false);
  assert.equal(one.voice.rate.change, null);
  assert.ok(!one.worse.includes("voiceRate"));
  // تسجيلات أقصر من 3 ثوانٍ لا تدخل أبداً
  const tiny = buildClinical({ ...base, voice: [...first, ...Array.from({ length: 30 }, (_, i) => clip(24 + (i % 7), 2.5, 2))] });
  assert.equal(tiny.voice.clipsRecent, 0);
  assert.equal(tiny.voice.secondsRecent, 0);
  // آخر أسبوع: 12 تسجيل × 6 ثوانٍ = 72 ثانية، أبطأ بوضوح: يُحسب
  const week = buildClinical({ ...base, voice: [...first, ...Array.from({ length: 12 }, (_, i) => clip(24 + (i % 7), 6, 10))] });
  assert.equal(week.voice.rate.enough, true);
  assert.equal(week.voice.secondsRecent, 72);
  assert.ok(week.voice.rate.worse);
});
