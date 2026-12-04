// tests/bn9-challenge.test.mjs
// BN9's challenge run (no hacknet) was first played on the plain daemon, at the
// hacking finish: 112 hours in it stood at hacking 1,459 of the 6,000 the world
// daemon wants. It now runs the Bladeburner engine (bn9/challenge.js) and
// finishes through the black ops - and, being the last and mildest Bladeburner
// node on the campaign, banks the 100,000 unspent skill points on the way
// (bladeburner.skillPointBank holds Operation Daedalus until they stand).
// Run: npm test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CONFIG, CHALLENGE, forNode, forReset, forHelper, isChallengeRun } from "../lib/config.js";
import { hackingFinishes, coreHoardWanted } from "../lib/daemon-core.js";
import { skillBankPending, spendableSkillPoints } from "../lib/bladeburner-logic.js";

const MARK = { sourceFileOverrides: new Map([[1, 3]]) };
const at = (currentNode, bitNodeOptions = {}) => ({ currentNode, ownedSF: new Map(), bitNodeOptions });
const challenge9 = at(9, { ...CHALLENGE[9].options, ...MARK });
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const MIN = 60_000;
const HOUR = 60 * MIN;

test("BN9's challenge run is the Bladeburner engine; BN9 proper is untouched", () => {
  assert.equal(isChallengeRun(challenge9), true);
  const cfg = forReset(challenge9);
  assert.equal(cfg.paths.daemon, "/bn9/challenge.js");
  assert.equal(cfg.bladeburner.enabled, true);
  // The condition: no hacknet income, no hacknet spending.
  assert.equal(cfg.hacknet.enabled, false);
  assert.equal(cfg.econ.hacknetNodes, false);
  // The node ends on the black ops, so no Red Pill hold and no Daedalus hoard.
  assert.equal(hackingFinishes(cfg), false);
  assert.equal(coreHoardWanted({}, cfg, cfg.paths.daemon), false);
  assert.ok(cfg.factions.hoardSkip.includes("Daedalus"));
  assert.equal(cfg.factions.pursueCompanyFactions, false, "the slot is Bladeburner's, not a megacorp's");

  const plain = forNode(9);
  assert.equal(plain.paths.daemon, "/bn9/daemon.js");
  assert.equal(plain.bladeburner.enabled, false);
  assert.equal(plain.hacknet.enabled, true);
  assert.equal(plain.factions.pursueCompanyFactions, true);
  assert.equal(forReset(at(9)), plain, "an ordinary BN9 run resolves to the node's own config");
});

test("the challenge run ranks augs, plays Go and lays out the Gift for Bladeburner", () => {
  const cfg = forReset(challenge9);
  const w = cfg.augs.value.weights;
  assert.equal(w.bladeburner_success_chance, 3);
  assert.equal(w.strength, 1);
  // BN9 proper prizes hacknet augs at 2.0 - worth nothing with hacknet off.
  assert.equal(forNode(9).augs.value.weights.hacknet_node_money, 2);
  assert.equal(w.hacknet_node_money, 0);
  assert.equal(cfg.augs.value.special["The Blade's Simulacrum"], 3);
  // BN9's install batching is kept (an install still resets every stat).
  assert.equal(cfg.augs.install.queuedThreshold, forNode(9).augs.install.queuedThreshold);
  assert.equal(cfg.go.opponents[0].name, "Tetrads");
  assert.ok(!cfg.go.opponents.some(o => o.name === "Netburners"), "Netburners' bonus is hacknet production");
  assert.equal(cfg.stanek.profile, "bladeburner");
});

test("the entry daemon exists and is the blade engine on the run's own config", () => {
  const src = read("bn9/challenge.js");
  assert.match(src, /runBladeDaemon\(ns, forReset\(ns\.getResetInfo\(\)\)\)/);
  // The path the config names is the file that exists.
  assert.equal(CHALLENGE[9].config.paths.daemon, "/bn9/challenge.js");
});

test("the entry daemon loads", async () => {
  const mod = await import("../bn9/challenge.js");
  assert.equal(typeof mod.main, "function");
});

test("BN6/BN7 challenge runs (no Bladeburner) are tuned for the hacking finish again", () => {
  for (const n of [6, 7]) {
    const node = forNode(n);
    assert.equal(node.augs.value.weights.hacking, 0.3, `BN${n} proper ranks augs for Bladeburner`);
    const cfg = forReset(at(n, { ...CHALLENGE[n].options, ...MARK }));
    assert.equal(cfg.paths.daemon, "/bn1/daemon.js");
    assert.equal(cfg.bladeburner.enabled, false);
    assert.equal(hackingFinishes(cfg), true, `BN${n}'s challenge ends on w0r1d_d43m0n`);
    // Every weight and special back at the default - none of BLADE_AUG_VALUE left.
    assert.deepEqual(cfg.augs.value.weights, CONFIG.augs.value.weights, `BN${n} weights`);
    assert.deepEqual(cfg.augs.value.special, CONFIG.augs.value.special, `BN${n} specials`);
    assert.equal(cfg.augs.value.special["The Red Pill"], 5);
    assert.deepEqual(cfg.go.opponents, CONFIG.go.opponents);
    assert.equal(cfg.stanek.profile, "hacking");
    // The node's install batching (augs cost triple in BN7) is not undone.
    assert.deepEqual(cfg.augs.install, node.augs.install);
  }
});

test("a plain run founds a gang once karma allows - the core only manages one that exists", () => {
  const src = read("lib/plain-daemon.js");
  assert.match(src, /setupGang: ns => \(ns\.getResetInfo\(\)\.bitNodeOptions\?\.disableGang \? null : maybeSetupGang\(ns, cfg\.gang\)\)/);
  // The gate the hook founds at is the node's own (-54,000 outside BN2).
  assert.equal(forReset(at(7, { ...CHALLENGE[7].options, ...MARK })).gang.karma, CONFIG.gang.karma);
});

test("forHelper: the run's config for the node being played, the plain node otherwise", () => {
  assert.equal(forHelper(9, challenge9), forReset(challenge9));
  assert.equal(forHelper(9, challenge9).bladeburner.enabled, true);
  assert.equal(forHelper(9, at(9)), forNode(9));
  // A helper handed another node's number (a hand run) gets that node, plain.
  assert.equal(forHelper(7, challenge9), forNode(7));
  assert.equal(forHelper(7, at(7)), forNode(7));
  // An arg that arrives as a string is still the node.
  assert.equal(forHelper(/** @type {any} */ ("9"), challenge9), forReset(challenge9));
});

test("every helper the engine places resolves through forHelper, or the overlay never reaches it", () => {
  // forNode(9).bladeburner.enabled is false: with forNode the sleeve manager
  // never entered Bladeburner mode and the cold boot refused to train.
  for (const f of ["lib/bladeburner.js", "lib/blade-upkeep.js", "lib/sleeves.js", "early/blade-boot.js"]) {
    const src = read(f);
    assert.match(src, /forHelper\(/, f);
    assert.doesNotMatch(src, /\bforNode\(/, `${f} still resolves a config with forNode`);
  }
});

test("the skill-point bank is on in BN9's challenge run only", () => {
  assert.equal(forReset(challenge9).bladeburner.skillPointBank, 100_000);
  assert.equal(CONFIG.bladeburner.skillPointBank, 0);
  for (const n of [6, 7, 9, 13, 14, 15]) assert.equal(forNode(n).bladeburner.skillPointBank, 0, `BN${n}`);
  assert.equal(CONFIG.bladeburner.skillPointBankAchievement, "BLADEBURNER_UNSPENT_100000");
});

test("skillBankPending: holds the finish until the bank has stood full, then lets go", () => {
  const o = { bank: 100_000, graceMs: 2 * MIN, maxMs: 36 * HOUR };
  const s = (x = {}) => ({ achieved: false, points: 0, fullMs: 0, heldMs: 0, ...x });
  // No bank configured: never in the way (every other Bladeburner node).
  assert.equal(skillBankPending(s(), { ...o, bank: 0 }).pending, false);
  // Filling.
  assert.equal(skillBankPending(s({ points: 40_000, heldMs: HOUR }), o).pending, true);
  // Full, but the game has not had its second to award the achievement yet.
  assert.equal(skillBankPending(s({ points: 100_000, fullMs: 10_000 }), o).pending, true);
  assert.deepEqual(skillBankPending(s({ points: 100_000, fullMs: 2 * MIN }), o), { pending: false, reason: "bank full" });
  // Already held (a second Bladeburner run): nothing to bank for.
  assert.equal(skillBankPending(s({ achieved: true }), o).pending, false);
  // The achievement table unread (null) is not "held".
  assert.equal(skillBankPending(s({ achieved: null, points: 5 }), o).pending, true);
});

test("skillBankPending: unknown points keep the hold, but never for good", () => {
  const o = { bank: 100_000, graceMs: 2 * MIN, maxMs: 36 * HOUR };
  // The upkeep helper has no host: points unknown. Hold...
  assert.equal(skillBankPending({ achieved: null, points: null, fullMs: 0, heldMs: HOUR }, o).pending, true);
  // ...until the cap, then the node may end without the achievement.
  assert.equal(skillBankPending({ achieved: null, points: null, fullMs: 0, heldMs: 36 * HOUR }, o).pending, false);
  assert.equal(skillBankPending({ achieved: false, points: 60_000, fullMs: 0, heldMs: 37 * HOUR }, o).pending, false);
});

test("the bank only fills while Daedalus is ready and held (what the daemon's hold arranges)", () => {
  // Before that every point goes to skills - they are what gets the ops done.
  assert.equal(spendableSkillPoints(5_000, 100_000, false), 5_000);
  // Held: nothing under the bank is spent, only the overflow.
  assert.equal(spendableSkillPoints(5_000, 100_000, true), 0);
  assert.equal(spendableSkillPoints(100_250, 100_000, true), 250);
});

test("the daemon holds Daedalus through the action loop's finishAllowed, and says why", () => {
  const daemon = read("lib/blade-daemon.js");
  assert.match(daemon, /this\._banking = finishPlanned && this\.bankPending\(ns, fin\)/);
  assert.match(daemon, /this\._finishAllowed = finishPlanned && !this\._banking/);
  // Installs stay held for the finish the run means to make, bank or no bank.
  assert.match(daemon, /finishAllowed: finishPlanned \}/);
  // Latched: releasing Daedalus un-settles the bank (the points are spent
  // again), and that must not start a second hold.
  assert.match(daemon, /if \(!\(BL\.skillPointBank > 0\) \|\| this\._bankDone\) return false/);
  assert.match(daemon, /banking: this\._banking/);
  assert.match(read("lib/bladeburner.js"), /banking: c\.banking === true/);
});
