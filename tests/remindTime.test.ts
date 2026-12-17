// وقت التذكير من كلام المستخدم، بتوقيت الإمارات
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRemindAt, formatRemind } from "../lib/remindTime.ts";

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

// 16 ديسمبر 21:30 بتوقيت الإمارات (متل مهمة مرت عمرو)
const NIGHT = new Date("2026-12-16T17:30:00Z");

test("hours said in standard Arabic words and ordinals", () => {
  assert.equal(uae(parseRemindAt("الساعة اثني عشر الظهر", NIGHT)), "12-17T12:00");
  assert.equal(uae(parseRemindAt("ذكرني الساعة اثنا عشر ظهراً", NIGHT)), "12-17T12:00");
  assert.equal(uae(parseRemindAt("الساعة الثانية عشرة ظهرا", NIGHT)), "12-17T12:00");
  assert.equal(uae(parseRemindAt("الساعة الحادية عشرة صباحاً", NIGHT)), "12-17T11:00");
  assert.equal(uae(parseRemindAt("الساعة إحدى عشرة الصبح", NIGHT)), "12-17T11:00");
  assert.equal(uae(parseRemindAt("بكرا الساعة الثالثة العصر", NOW)), "12-17T15:00");
  assert.equal(uae(parseRemindAt("الساعة الواحدة الظهر", NOW)), "12-16T13:00");
  assert.equal(uae(parseRemindAt("الساعة الخامسة مساءً", NOW)), "12-16T17:00");
  assert.equal(uae(parseRemindAt("الساعة الثامنة والنصف الصبح", NOW)), "12-17T08:30");
  assert.equal(uae(parseRemindAt("الساعة عشرة الصبح", NOW)), "12-17T10:00");
  assert.equal(uae(parseRemindAt("الساعة طناش الظهر", NIGHT)), "12-17T12:00");
  assert.equal(uae(parseRemindAt("at twelve noon", NIGHT)), "12-17T12:00");
});

test("answer to 'plan for tomorrow' puts times on tomorrow", () => {
  const EVE = new Date("2026-12-16T16:00:00Z"); // 8 المسا
  assert.equal(uae(parseRemindAt("الساعة 9 بروح عالسوق", EVE)), "12-16T21:00");
  assert.equal(uae(parseRemindAt("الساعة 9 بروح عالسوق", EVE, { defaultTomorrow: true })), "12-17T09:00");
  assert.equal(uae(parseRemindAt("الساعة 5 العصر موعد", EVE, { defaultTomorrow: true })), "12-17T17:00");
  assert.equal(uae(parseRemindAt("الليلة الساعة 10 اتصل بأمي", EVE, { defaultTomorrow: true })), "12-16T22:00");
});

test("reminder time said back to the user", () => {
  assert.equal(formatRemind(new Date("2026-12-17T08:00:00Z"), NIGHT, "ar"), "بكرا الساعة 12:00 الظهر");
  assert.equal(formatRemind(new Date("2026-12-16T17:30:00Z"), NOW, "ar"), "اليوم الساعة 9:30 المسا");
  assert.equal(formatRemind(new Date("2026-12-17T05:00:00Z"), NOW, "en"), "tomorrow at 9:00 am");
  assert.equal(formatRemind(new Date("2026-12-19T12:00:00Z"), NOW, "ar"), "يوم 19/12 الساعة 4:00 بعد العصر");
});

test("bare 3 o'clock means the afternoon, never 3 at night", () => {
  const LATE = new Date("2026-12-17T18:00:00Z"); // 10 بالليل
  assert.equal(uae(parseRemindAt("روح عالدكتور الساعة 3", LATE)), "12-18T15:00");
  assert.equal(uae(parseRemindAt("الساعة 3", NOW)), "12-16T15:00");
  assert.equal(uae(parseRemindAt("موعد الساعة تلاتة", NOW)), "12-16T15:00");
  assert.equal(uae(parseRemindAt("الساعة 3 بالليل", NOW)), "12-17T03:00"); // قالها صراحة
  assert.equal(uae(parseRemindAt("الساعة 6 الصبح", NOW)), "12-17T06:00");
});

test("day-part words without the word 'hour'", () => {
  assert.equal(uae(parseRemindAt("روح عالدكتور 3 العصر", NOW)), "12-16T15:00");
  assert.equal(uae(parseRemindAt("روح عالدكتور تلاتة العصر", NOW)), "12-16T15:00");
  assert.equal(uae(parseRemindAt("الساعة 5 بعد الظهر", NOW)), "12-16T17:00");
  assert.equal(uae(parseRemindAt("الساعة 3 بعد الضهر", NOW)), "12-16T15:00");
  assert.equal(uae(parseRemindAt("بكرا تسعة الصبح", NOW)), "12-17T09:00");
});

test("day-part word follows the hour", () => {
  const at = (h: number) => formatRemind(new Date(Date.UTC(2026, 11, 16, h - 4 < 0 ? h + 20 : h - 4)), new Date("2026-12-16T02:00:00Z"), "ar");
  assert.match(at(7), /الصبح$/);
  assert.match(at(12), / الظهر$/);
  assert.match(at(13), /بعد الظهر$/);
  assert.match(at(15), /3:00 بعد العصر$/);
  assert.match(at(19), /المسا$/);
  assert.match(at(23), /بالليل$/);
});
