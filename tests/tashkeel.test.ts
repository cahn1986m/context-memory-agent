import { test } from "node:test";
import assert from "node:assert/strict";
import { sameText, bareLetters, hasArabic } from "../lib/tashkeelText.ts";

test("vowelled text with the same letters is accepted", () => {
  assert.equal(sameText("بدي روح عالسوق بكرا", "بَدِّي رُوح عَالسُّوق بُكْرَا"), true);
  assert.equal(sameText("Majed كان منيح معك", "Majed كَان مْنِيح مَعَك"), true);
});

test("a changed or added word is refused", () => {
  assert.equal(sameText("بدي روح عالسوق", "أُرِيدُ الذَّهَابَ إِلَى السُّوق"), false);
  assert.equal(sameText("بدي روح", "بَدِّي رُوح هَلَّق"), false);
});

test("helpers", () => {
  assert.equal(bareLetters("مَرْحَبًا  يا"), "مرحبا يا");
  assert.equal(hasArabic("hello"), false);
});

test("adding a hamza to an alef is fine", () => {
  assert.equal(sameText("انا رايح عالشغل", "أَنَا رَايِح عَالشُّغُل"), true);
});
