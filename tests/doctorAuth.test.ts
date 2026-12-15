// قفل بوابة الطبيب: كلمة السر، بصمة الكوكي، وعرض الديمو المحصور بديمو هذا المتصفح
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  configuredPassword, doctorToken, passwordMatches, tokenValid, parseDemoCodes, addDemoCode,
  accessFrom, canSeeCycle, hasAnyAccess, DOC_COOKIE, DEMO_COOKIE, DEMO_MAX_CODES,
} from "../lib/doctorAuth.ts";

test("no password set: nobody gets full access", () => {
  assert.equal(configuredPassword(undefined), null);
  assert.equal(configuredPassword("   "), null);
  assert.equal(passwordMatches("", null), false);
  assert.equal(passwordMatches("anything", null), false);
  assert.equal(tokenValid(doctorToken("x"), null), false);
});

test("password check", () => {
  assert.equal(passwordMatches("Secret-123", "Secret-123"), true);
  assert.equal(passwordMatches(" Secret-123 ", "Secret-123"), true);
  assert.equal(passwordMatches("secret-123", "Secret-123"), false);
  assert.equal(passwordMatches("", "Secret-123"), false);
});

test("cookie token: not the password itself, and changes with the password", () => {
  const tok = doctorToken("Secret-123");
  assert.ok(!tok.includes("Secret"));
  assert.equal(tokenValid(tok, "Secret-123"), true);
  assert.equal(tokenValid(tok, "Other-456"), false);
  assert.equal(tokenValid("forged", "Secret-123"), false);
  assert.equal(tokenValid(undefined, "Secret-123"), false);
});

test("demo codes: only valid codes, newest kept, no duplicates", () => {
  assert.deepEqual(parseDemoCodes(undefined), []);
  assert.deepEqual(parseDemoCodes("CM-AAAA-1111,bad,<x>"), ["CM-AAAA-1111"]);
  let v: string | undefined;
  for (let i = 0; i < DEMO_MAX_CODES + 2; i++) v = addDemoCode(v, `CM-AAAA-000${i}`);
  const list = parseDemoCodes(v);
  assert.equal(list.length, DEMO_MAX_CODES);
  assert.equal(list.at(-1), `CM-AAAA-000${DEMO_MAX_CODES + 1}`);
  assert.deepEqual(parseDemoCodes(addDemoCode("CM-AAAA-1111", "cm-aaaa-1111")), ["CM-AAAA-1111"]);
});

test("access: password sees all, demo view sees only its own demo cycles", () => {
  const pw = "Secret-123";
  const cookies = (m: Record<string, string>) => (n: string) => m[n];
  const none = accessFrom(cookies({}), pw);
  assert.equal(hasAnyAccess(none), false);

  const full = accessFrom(cookies({ [DOC_COOKIE]: doctorToken(pw) }), pw);
  assert.equal(full.full, true);
  assert.equal(canSeeCycle(full, { code: "CM-REAL-0001", isDemo: false }), true);

  const demo = accessFrom(cookies({ [DEMO_COOKIE]: "CM-DEMO-0001" }), pw);
  assert.equal(demo.full, false);
  assert.equal(hasAnyAccess(demo), true);
  assert.equal(canSeeCycle(demo, { code: "CM-DEMO-0001", isDemo: true }), true);
  assert.equal(canSeeCycle(demo, { code: "CM-DEMO-0002", isDemo: true }), false);
  // كود حقيقي في كوكي الديمو لا يفتح شيئاً
  const sneaky = accessFrom(cookies({ [DEMO_COOKIE]: "CM-REAL-0001" }), pw);
  assert.equal(canSeeCycle(sneaky, { code: "CM-REAL-0001", isDemo: false }), false);

  // كوكي قديم بعد تغيير كلمة السر لا يعطي دخولاً كاملاً
  const stale = accessFrom(cookies({ [DOC_COOKIE]: doctorToken("old-pass") }), pw);
  assert.equal(stale.full, false);
});
