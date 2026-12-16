// وقت التذكير من كلام المستخدم، بتوقيت الإمارات
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRemindAt } from "../lib/remindTime.ts";

// 16 ديسمبر 10:00 بتوقيت الإمارات = 06:00 UTC
const NOW = new Date("2026-12-16T06:00:00Z");
const uae = (d: Date | null) => (d ? new Date(d.getTime() + 4 * 3600_000).toISOString().slice(5, 16) : null);

test("Arabic clock times", () => {
  assert.equal(uae(parseRemindAt("ذكرني آخد الدوا الساعة 9", NOW)), "12-16T21:00"); // 9 الصبح فات، يعني 9 المسا
  assert.equal(uae(parseRemindAt("ذكرني الساعة 11 اتصل بأمي", NOW)), "12-16T11:00");
  assert.equal(uae(parseRemindAt("بكرا الساعة 3 العصر موعد الدكتور", NOW)), "12-17T15:00");
  assert.equal(uae(parseRemindAt("بكرا الساعة 3", NOW)), "12-17T15:00");
  assert.equal(uae(parseRemindAt("بكرا الصبح الساعة 8", NOW)), "12-17T08:00");
  assert.equal(uae(parseRemindAt("الساعة ٧ ونص بالليل", NOW)), "12-16T19:30");
  assert.equal(uae(parseRemindAt("الساعة تسعة الصبح", NOW)), "12-17T09:00");
  assert.equal(uae(parseRemindAt("الساعة 5:15 المسا", NOW)), "12-16T17:15");
});

test("English clock times", () => {
  assert.equal(uae(parseRemindAt("remind me to call Sam at 9pm", NOW)), "12-16T21:00");
  assert.equal(uae(parseRemindAt("tomorrow at 9", NOW)), "12-17T09:00");
  assert.equal(uae(parseRemindAt("pay rent at 9:30 am", NOW)), "12-17T09:30");
  assert.equal(uae(parseRemindAt("dentist 4pm", NOW)), "12-16T16:00");
  assert.equal(uae(parseRemindAt("meeting at noon", NOW)), null);
});

test("relative times", () => {
  assert.equal(uae(parseRemindAt("ذكرني بعد نص ساعة", NOW)), "12-16T10:30");
  assert.equal(uae(parseRemindAt("بعد ساعتين", NOW)), "12-16T12:00");
  assert.equal(uae(parseRemindAt("بعد 10 دقايق", NOW)), "12-16T10:10");
  assert.equal(uae(parseRemindAt("in 20 minutes", NOW)), "12-16T10:20");
});

test("no time, no reminder", () => {
  for (const s of ["buy 3 apples", "اشتري خبز", "call mom tomorrow", "", null, "دفعت 50 درهم"])
    assert.equal(parseRemindAt(s as string, NOW), null, String(s));
});
