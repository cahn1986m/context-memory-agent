// دفعة قادمة تصير مهمة، والمصروف فقط لما يقول "دفعت"
import { test } from "node:test";
import assert from "node:assert/strict";
import { isPlannedPayment, plannedTaskText, saysPaid, itemPlanned } from "../lib/plannedPay.ts";
import { remindOnDay } from "../lib/remindTime.ts";

test("future or owed payments are planned, not spent", () => {
  for (const s of [
    "بكرا بدي ادفع الإيجار 2000",
    "بكرا بدي إدفع فاتورة الكهربا 300",
    "لازم ادفع 300 للكهربا",
    "رح ادفع القسط أول الشهر",
    "عليّ دفعة 500 للمدرسة",
    "علي قسط السيارة 1200",
    "ذكرني ادفع النت 250",
    "بدفع الإيجار بكرا",
    "لسا ما دفعت فاتورة المي 90",
    "بكرا بدي اشتري غسالة ب 1500",
    "I need to pay rent tomorrow 3000",
    "remind me to pay the internet bill 250",
  ]) assert.equal(isPlannedPayment(s), true, s);
});

test("money already spent stays an expense", () => {
  for (const s of [
    "دفعت فاتورة الكهربا 300",
    "صرفت 25 على القهوة",
    "اشتريت خضرة ب 40",
    "مبارح دفعت الإيجار 2000",
    "paid 50 for lunch",
    "قهوة 15 درهم",
    "بنزين 100",
  ]) assert.equal(isPlannedPayment(s), false, s);
});

test("amount kept in the task text", () => {
  assert.equal(plannedTaskText("ادفع الإيجار", 2000, null, "ar"), "ادفع الإيجار (2000 درهم)");
  assert.equal(plannedTaskText("ادفع الإيجار 2000", 2000, "AED", "ar"), "ادفع الإيجار 2000");
  assert.equal(plannedTaskText("pay rent", 3000, "AED", "en"), "pay rent (AED 3000)");
});

test("tomorrow without a clock reminds at 10 in the morning that day", () => {
  const NOW = new Date("2026-12-17T18:00:00Z"); // 10 بالليل
  const uae = (d: Date | null) => (d ? new Date(d.getTime() + 4 * 3600_000).toISOString().slice(5, 16) : null);
  assert.equal(uae(remindOnDay("بكرا بدي ادفع الإيجار", NOW)), "12-18T10:00");
  assert.equal(uae(remindOnDay("بعد بكرا ادفع القسط", NOW)), "12-19T10:00");
  assert.equal(remindOnDay("لازم ادفع الكهربا", NOW), null);
});

test("Amr's Dec 29 note: past fuel and credit are spent, paying the mechanic is later", () => {
  assert.equal(saysPaid("عبيت بالسيارة الجديدة اللي استأجرتها خمسة وتمانين درهم بنزين"), true);
  assert.equal(saysPaid("عبيت رصيد بتلاتين درهم"), true);
  assert.equal(isPlannedPayment("عبيت رصيد بتلاتين درهم"), false);
  assert.equal(isPlannedPayment("أدفع للمصلح الجديد مية وأربعين درهم تكلفة النقل"), true);
  assert.equal(isPlannedPayment("بدي ادفعله 140 بس يجي"), true);
  assert.equal(saysPaid("ما دفعت الإيجار"), false);
  assert.equal(isPlannedPayment("دفعت للمصلح 140"), false);
  assert.equal(isPlannedPayment("I filled up the car for 85"), false);
});

test("each item in one long note is judged by its own verb", () => {
  const sentence = "بدي سلّمها للمصلح الجديد الساعة تلاتة ونص، وأدفع للمصلح الجديد مية وأربعين درهم بس يجي، وعبيت بالسيارة خمسة وتمانين درهم بنزين، وعبيت رصيد بتلاتين درهم";
  assert.equal(itemPlanned("أدفع للمصلح الجديد مية وأربعين درهم تكلفة النقل", sentence), true);
  assert.equal(itemPlanned("عبيت بالسيارة الجديدة اللي استأجرتها خمسة وتمانين درهم بنزين", sentence), false);
  assert.equal(itemPlanned("عبيت رصيد بتلاتين درهم", sentence), false);
  // جملة كلها لقدّام: البند بلا فعل بيضل مهمة
  assert.equal(itemPlanned("الإيجار 2000", "بكرا بدي ادفع الإيجار 2000"), true);
});

test("paying closes the planned payment task it matches (S6)", async () => {
  const { matchDone } = await import("../lib/keepWords.ts");
  const open = [
    { id: "a", text: "ادفع للمصلح الجديد مية وأربعين درهم تكلفة النقل (140 درهم)" },
    { id: "b", text: "ادفع الإيجار 2000 درهم" },
    { id: "c", text: "اتصل بفادي" },
  ].filter((o) => isPlannedPayment(o.text));
  assert.deepEqual(open.map((o) => o.id), ["a", "b"]);
  assert.equal(saysPaid("دفعت للمصلح 140 درهم"), true);
  assert.deepEqual(matchDone(["دفعت للمصلح 140 درهم"], open).ids, ["a"]);
  assert.deepEqual(matchDone(["دفعت 30 درهم قهوة"], open).ids, []);
});
