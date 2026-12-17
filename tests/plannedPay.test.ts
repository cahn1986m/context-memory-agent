// دفعة قادمة تصير مهمة، والمصروف فقط لما يقول "دفعت"
import { test } from "node:test";
import assert from "node:assert/strict";
import { isPlannedPayment, plannedTaskText } from "../lib/plannedPay.ts";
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
