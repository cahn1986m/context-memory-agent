// بقاء التسجيل الصوتي: يُحذف بعد القياس، ويبقى 24 ساعة كحد أقصى إن فشل القياس، والتسجيلات القديمة لا تُمس
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  deleteAfterMeasure, underRule, isExpired, expiryCutoff, AUDIO_RULE_FROM, AUDIO_KEEP_HOURS,
} from "../lib/audioRetention.ts";

const H = 3600_000;

test("deleted right after a successful measure, or when it can never be measured", () => {
  assert.equal(deleteAfterMeasure(true, null), true);
  assert.equal(deleteAfterMeasure(false, "fewWords"), true);
});

test("kept for a retry when measuring failed for a passing reason", () => {
  assert.equal(deleteAfterMeasure(false, "noKey"), false);
  assert.equal(deleteAfterMeasure(false, "gemini-3.5-flash-lite: no answer"), false);
  assert.equal(deleteAfterMeasure(false, "unreadable"), false);
});

test("24 hour limit for failed recordings", () => {
  assert.equal(AUDIO_KEEP_HOURS, 24);
  const now = new Date(AUDIO_RULE_FROM.getTime() + 100 * H);
  assert.equal(expiryCutoff(now).getTime(), now.getTime() - 24 * H);
  assert.equal(isExpired(new Date(now.getTime() - 23 * H), now), false);
  assert.equal(isExpired(new Date(now.getTime() - 25 * H), now), true);
});

test("recordings from before the change are never deleted by the rule", () => {
  const before = new Date(AUDIO_RULE_FROM.getTime() - 1000);
  assert.equal(underRule(before), false);
  assert.equal(isExpired(before, new Date(AUDIO_RULE_FROM.getTime() + 1000 * H)), false);
  assert.equal(underRule(new Date(AUDIO_RULE_FROM.getTime() + 1000)), true);
});
