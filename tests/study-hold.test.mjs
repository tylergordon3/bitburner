// tests/study-hold.test.mjs
// The pure maths of tools/study-hold.js (Intelligence 255 + Massive debt).
import { test } from "node:test";
import assert from "node:assert/strict";
import { intSkill, intExpFor, studyCost, studyEtaHours } from "../tools/study-hold.js";

test("intelligence 255 wants ~1.497m exp (Person.calculateSkill, mult 1)", () => {
  const need = intExpFor(255);
  assert.ok(need > 1.49e6 && need < 1.50e6, String(need));
  assert.equal(intSkill(need + 1), 255);
  assert.equal(intSkill(need - 5_000), 254);
  // The BN10 challenge save of 2026-12-19: exp 275,208 is intelligence 200.
  assert.equal(intSkill(275_207.87), 200);
});

test("Improve Studying costs 50 x (level + 1) a level (HashUpgrade.getCost)", () => {
  assert.equal(studyCost(0), 50);
  assert.equal(studyCost(0, 3), 50 * (1 + 2 + 3));
  assert.equal(studyCost(10, 2), 50 * (11 + 12));
  // 25 x N x (N + 1) from nothing to N.
  assert.equal(studyCost(0, 100), 25 * 100 * 101);
});

test("the hold's estimate: hours with a fleet, never without one", () => {
  const base = { exp: 275_208, target: intExpFor(255), level: 0, hashes: 0, heads: 1 + 8 * 0.92 };
  const big = studyEtaHours({ ...base, hashRate: 7_000 });
  const small = studyEtaHours({ ...base, hashRate: 1_000 });
  assert.ok(big > 2 && big < 6, `7k hashes/s: ${big}h`);
  assert.ok(small > big && small < 10, `1k hashes/s: ${small}h`);
  // The player alone (the BN10 challenge) is ~8x slower at the same rate.
  const alone = studyEtaHours({ ...base, heads: 1, hashRate: 1_000 });
  assert.ok(alone > small * 2, `alone: ${alone}h`);
  // No fleet: 0.04 x 8.4 exp/s is ~1,000h - past the cap.
  assert.equal(studyEtaHours({ ...base, hashRate: 0 }), Infinity);
  assert.equal(studyEtaHours({ ...base, exp: base.target, hashRate: 0 }), 0);
});
