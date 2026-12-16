import { test } from "node:test";
import assert from "node:assert/strict";
import { nudgeDue, currentSlot } from "../lib/nudge.ts";

// أوقات بتوقيت الإمارات: 10:00 = 06:00 UTC
const T = (uaeHHMM: string) => new Date(`2026-12-16T${uaeHHMM}:00+04:00`);

test("nudge fires once per slot, at 10, 15 and 20 UAE time", () => {
  assert.equal(currentSlot(T("09:59")), null);
  assert.equal(nudgeDue(T("10:00"), null, null), "send");
  assert.equal(nudgeDue(T("10:01"), T("10:00"), null), "none");
  assert.equal(nudgeDue(T("15:00"), T("10:00"), null), "send");
  assert.equal(nudgeDue(T("20:30"), T("15:00"), null), "send");
});

test("no late nudge after an hour, and none right after recording", () => {
  assert.equal(nudgeDue(T("11:30"), null, null), "none");
  assert.equal(nudgeDue(T("15:00"), T("10:00"), T("14:10")), "skip");
  assert.equal(nudgeDue(T("15:00"), T("10:00"), T("12:30")), "send");
});
