import { test } from "node:test";
import assert from "node:assert/strict";
import { hashPin, verifyPin, validPin, sessionToken, tokenCode, tokenMatches } from "../lib/patientPin.ts";

const S = "secret-a";

test("PIN must be exactly 4 digits", () => {
  assert.equal(validPin("1234"), true);
  for (const bad of ["123", "12345", "12a4", "", 1234, null]) assert.equal(validPin(bad), false);
});

test("hash verifies only the right PIN, and is salted", () => {
  const h = hashPin("4821");
  assert.equal(verifyPin("4821", h), true);
  assert.equal(verifyPin("4822", h), false);
  assert.notEqual(hashPin("4821"), h);
  assert.equal(verifyPin("4821", null), false);
});

test("real cycle without PIN gets no session", () => {
  assert.equal(sessionToken({ code: "CM-AAAA-BBBB", isDemo: false, pinHash: null }, S), null);
});

test("the code alone is not a valid cookie (old cookie format, or forged)", () => {
  const c = { code: "CM-AAAA-BBBB", isDemo: false, pinHash: hashPin("1111") };
  assert.equal(tokenMatches("CM-AAAA-BBBB", c, S), false);
  assert.equal(tokenMatches("CM-AAAA-BBBB.deadbeef", c, S), false);
  const tok = sessionToken(c, S)!;
  assert.equal(tokenCode(tok), "CM-AAAA-BBBB");
  assert.equal(tokenMatches(tok, c, S), true);
  assert.equal(tokenMatches(tok, c, "other-secret"), false);
});

test("resetting or changing the PIN drops old sessions", () => {
  const c = { code: "CM-AAAA-BBBB", isDemo: false, pinHash: hashPin("1111") };
  const tok = sessionToken(c, S)!;
  assert.equal(tokenMatches(tok, { ...c, pinHash: null }, S), false);
  assert.equal(tokenMatches(tok, { ...c, pinHash: hashPin("1111") }, S), false);
});

test("demo cycles sign in without a PIN", () => {
  const d = { code: "CM-DEMO-0001", isDemo: true, pinHash: null };
  const tok = sessionToken(d, S)!;
  assert.equal(tokenMatches(tok, d, S), true);
  assert.equal(tokenMatches("CM-DEMO-0001", d, S), false);
});
