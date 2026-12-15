// اختبارات علامات الذاكرة في الكلام: التحقق من رد Claude، والقواعد الاحتياطية، ونص الطلب.
// دقة Claude نفسه تُقاس من صفحة الاستهلاك (زر "فحص الدقة")، لأن الاختبار هنا يعمل بلا مفتاح.
import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeMarkers, detectMarkersByRules, buildUserMessage, parseStored, todayLine } from "../lib/markers.ts";
import { EVAL_CASES, EVAL_NOW, scoreEval } from "../lib/markerEval.ts";

test("sanitizeMarkers: keeps only known kinds with a quote that is really in the sentence", () => {
  const s = "ما لقيت هداك الشي اللي بفتح فيه الباب";
  const out = sanitizeMarkers(
    {
      markers: [
        { kind: "wordFinding", quote: "هداك الشي" },
        { kind: "wordFinding", quote: "الباب" }, // نفس النوع مرتين: يُحذف الثاني
        { kind: "repeat", quote: "كلام غير موجود بالجملة" }, // اقتباس مختلق
        { kind: "diagnosis", quote: "هداك" }, // نوع غير معروف
      ],
    },
    s,
  );
  assert.deepEqual(out, [{ kind: "wordFinding", quote: "هداك الشي" }]);
  assert.deepEqual(sanitizeMarkers(null, s), []);
  assert.deepEqual(sanitizeMarkers({ markers: "x" }, s), []);
});

test("sanitizeMarkers: quote matching ignores Arabic letter forms and punctuation", () => {
  const out = sanitizeMarkers({ markers: [{ kind: "trailing", quote: "شو كنت بدي قول" }] }, "رحت عند... شو كنت بدّي قول؟");
  assert.equal(out.length, 1);
});

test("buildUserMessage: gives today's real date and the earlier sentences", () => {
  const msg = buildUserMessage("اليوم الجمعة", [{ text: "رحت عالسوق", daysAgo: 1 }], EVAL_NOW);
  assert.ok(msg.includes("Tuesday 15 December 2026"), msg);
  assert.ok(msg.includes("[yesterday] رحت عالسوق"));
  assert.ok(msg.endsWith("اليوم الجمعة"));
  assert.ok(todayLine(EVAL_NOW).includes("10:00"));
});

test("parseStored: tolerates bad stored values", () => {
  assert.deepEqual(parseStored(null), []);
  assert.deepEqual(parseStored([{ kind: "repeat", quote: "x" }, { kind: "nope", quote: "y" }, 3]), [
    { kind: "repeat", quote: "x" },
  ]);
});

test("rules fallback: honest score on the synthetic set (no false alarms on routine logs)", () => {
  const res = EVAL_CASES.map((c) => ({ id: c.id, got: detectMarkersByRules(c.sentence, c.prior, EVAL_NOW).map((m) => m.kind) }));
  const s = scoreEval(res);
  const line = Object.entries(s.perKind)
    .map(([k, v]) => `${k} ${v.tp}/${v.tp + v.fn} fp${v.fp}`)
    .join(" · ");
  console.log(`rules: exact ${s.exact}/${s.cases} · false alarms ${s.falseAlarmCases}/${s.noMarkerCases} · ${line}`);
  // القواعد احتياط فقط: نطلب ألا تُطلق إنذاراً كاذباً على أكثر من حالة واحدة من جمل الروتين
  assert.ok(s.falseAlarmCases <= 1);
});

test("synthetic set is labelled for every kind and has negatives", () => {
  for (const k of ["repeat", "wordFinding", "timeConfusion", "trailing"]) {
    assert.ok(EVAL_CASES.filter((c) => c.expect.includes(k as never)).length >= 4, k);
  }
  assert.ok(EVAL_CASES.filter((c) => !c.expect.length).length >= 10);
  assert.equal(new Set(EVAL_CASES.map((c) => c.id)).size, EVAL_CASES.length);
});
