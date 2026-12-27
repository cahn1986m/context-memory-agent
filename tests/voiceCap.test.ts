import { test } from "node:test";
import assert from "node:assert/strict";
import { voiceMonthKey, VOICE_MONTHLY_CAP } from "../lib/voiceCap.ts";

test("voice cap counts per user per UAE month", () => {
  assert.equal(VOICE_MONTHLY_CAP, 30);
  assert.equal(voiceMonthKey("c1", new Date("2026-12-31T21:00:00Z")), "voice:c1:2027-01");
  assert.equal(voiceMonthKey("c1", new Date("2026-12-31T19:00:00Z")), "voice:c1:2026-12");
});
