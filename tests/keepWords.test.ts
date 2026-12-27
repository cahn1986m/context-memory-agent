import { test } from "node:test";
import assert from "node:assert/strict";
import { keepSpoken, overlap, saysDone, matchDone, contentWords } from "../lib/keepWords.ts";

test("translation to English falls back to the spoken Arabic", () => {
  const spoken = "بدي روح عالحديقة ونعمل شوي";
  assert.equal(keepSpoken("Go to a park and do a barbecue", spoken), spoken);
});

test("MSA third person rewrite falls back to the spoken words", () => {
  const spoken = "صار نقاش قوي مع مرتي عن السفر عالأمانة وما رح سافر";
  assert.equal(keepSpoken("كان نقاش قوي مع الزوجة عن السفر للأمانة، لن يسافر", spoken), spoken);
});

test("an item copied from the user's words is kept", () => {
  const spoken = "يعني بكرا لازم اتصل بالمورد الساعة 10 وصرفت 20 درهم قهوة";
  assert.equal(keepSpoken("لازم اتصل بالمورد الساعة 10", spoken), "لازم اتصل بالمورد الساعة 10");
  assert.ok(overlap("صرفت 20 درهم قهوة", spoken) >= 0.75);
});

test("English stays English", () => {
  assert.equal(keepSpoken("call the supplier at 10", "um I need to call the supplier at 10"), "call the supplier at 10");
});

test("saysDone", () => {
  assert.ok(saysDone("خلصت مهمتين اليوم"));
  assert.ok(saysDone("I finished the report"));
  assert.ok(!saysDone("بدي خلص التقرير بكرا"));
});

test("matchDone ticks the clear task, refuses to guess on counts", () => {
  const open = [
    { id: "a", text: "تجهيز الغدا للبطولة" },
    { id: "b", text: "دفع 105 للبطولة" },
    { id: "c", text: "فحص نظر لشهادة السواقة" },
  ];
  assert.deepEqual(matchDone(["فحص النظر"], open), { ids: ["c"], unclear: false });
  assert.deepEqual(matchDone(["مهمتين اليوم"], open), { ids: [], unclear: true });
  assert.equal(contentWords("خلصت مهمتين اليوم").length, 0);
  // "البطولة" بمهمتين: ما منخمّن
  assert.deepEqual(matchDone(["البطولة"], open), { ids: [], unclear: true });
});
