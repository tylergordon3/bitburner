// tests/trophy.test.mjs
// The trophy run (CONFIG.moneyRunNode + MONEY_RUN, lib/trophy-logic.js) and the
// Steam view of the achievements (lib/achievements-logic.js steamProgress).
import { test } from "node:test";
import assert from "node:assert/strict";
import { trophyPhase, neuroFluxBribeWishes, readHoldMarker, TROPHY } from "../lib/trophy-logic.js";
import { CONFIG, forNode, forReset, CHALLENGE } from "../lib/config.js";
import { steamProgress, STEAM_IDS, NOT_IN_STEAM, ALL_ACHIEVEMENTS, STEAM_ROUTE, ACHIEVEMENT_PLAN } from "../lib/achievements-logic.js";

const T = forNode(1).trophy;
const HOUR = 3_600_000;
const base = { nfLevel: 50, hacking: 3_000, intelligence: 200, skillPoints: 10, held: new Set(), finaleSince: 0, now: 10 * HOUR, holdDone: false };

test("BN1 is the trophy run: Bladeburner engine, never finished, ordinary installs", () => {
  const cfg = forNode(1);
  assert.equal(CONFIG.moneyRunNode, 1);
  assert.equal(cfg.paths.daemon, "/bn1/trophy.js");
  assert.equal(cfg.trophy.enabled, true);
  assert.equal(cfg.bladeburner.enabled, true);
  assert.equal(cfg.bladeburner.skillPointBank, 100_000);
  assert.equal(cfg.backdoor.skipFinalHost, true);
  assert.equal(cfg.hacknet.enabled, true);
  assert.equal(cfg.corp.seedHoard.enabled, true);
  // Early installs are what grow a node: the ordinary thresholds, not 40.
  assert.equal(cfg.augs.install.queuedThreshold, CONFIG.augs.install.queuedThreshold);
  assert.deepEqual(cfg.augs.install.neuroFluxBribe, { levels: 40, target: 255 });
  assert.equal(cfg.augs.install.buy, true);
  // Nowhere else.
  for (const n of [2, 3, 9, 10, 12]) {
    assert.equal(forNode(n).trophy.enabled, false, `BN${n}`);
    assert.equal(forNode(n).augs.install.neuroFluxBribe, null, `BN${n}`);
  }
});

test("a challenge run of BN1 does not inherit the trophy overlay", () => {
  const reset = {
    currentNode: 1,
    bitNodeOptions: { ...CHALLENGE[1].options, sourceFileOverrides: new Map([[1, 3]]) },
  };
  const cfg = forReset(reset);
  assert.equal(cfg.trophy.enabled, false);
  assert.equal(cfg.paths.daemon, "/bn1/daemon.js");
  assert.equal(cfg.bladeburner.enabled, false);
  // ...while an ordinary BN1 entry does.
  assert.equal(forReset({ currentNode: 1, bitNodeOptions: {} }).paths.daemon, "/bn1/trophy.js");
});

test("trophy phases: build until NeuroFlux 255 is installed", () => {
  assert.equal(trophyPhase(base, T).phase, "build");
  assert.equal(trophyPhase({ ...base, nfLevel: 254 }, T).phase, "build");
  // Queued levels do not count: only what is installed (getResetInfo().ownedAugs).
  const finale = trophyPhase({ ...base, nfLevel: 255, finaleSince: base.now }, T);
  assert.equal(finale.phase, "finale");
  assert.ok(finale.waiting.some(w => w.startsWith("hacking")));
  // The achievement held counts as well (a save read after the level).
  assert.equal(trophyPhase({ ...base, held: new Set([TROPHY.neuroFlux]) }, T).phase, "finale");
});

test("trophy phases: the hold waits for hacking and the bank, each within its patience", () => {
  const f = { ...base, nfLevel: 255, finaleSince: base.now };
  // Both met: hold, with the debt.
  const ready = trophyPhase({ ...f, hacking: 100_000, skillPoints: 100_000 }, T);
  assert.deepEqual([ready.phase, ready.debt], ["hold", true]);
  // Hacking met, bank short: finale until bankWaitMs.
  const banking = { ...f, hacking: 120_000, skillPoints: 40_000 };
  assert.equal(trophyPhase(banking, T).phase, "finale");
  assert.equal(trophyPhase({ ...banking, now: f.finaleSince + T.bankWaitMs }, T).phase, "hold");
  // Bank met, hacking short: hold after hackingWaitMs.
  const hackShort = { ...f, hacking: 90_000, skillPoints: 100_000 };
  assert.equal(trophyPhase(hackShort, T).phase, "finale");
  assert.equal(trophyPhase({ ...hackShort, now: f.finaleSince + T.hackingWaitMs }, T).phase, "hold");
  // Debt already held: the hold is for intelligence only.
  assert.equal(trophyPhase({ ...f, hacking: 1e5, skillPoints: 1e5, held: new Set([TROPHY.debt]) }, T).debt, false);
});

test("trophy phases: no second hold - marker done, or both its achievements held", () => {
  const f = { ...base, nfLevel: 255, finaleSince: base.now, hacking: 1e5, skillPoints: 1e5 };
  assert.equal(trophyPhase({ ...f, holdDone: true }, T).phase, "done");
  assert.equal(trophyPhase({ ...f, intelligence: 255, held: new Set([TROPHY.debt]) }, T).phase, "done");
  // Intelligence alone is not enough while the debt is missing.
  assert.equal(trophyPhase({ ...f, intelligence: 255 }, T).phase, "hold");
  // Hold done but the bank still short: the finale goes on (no installs).
  assert.equal(trophyPhase({ ...f, skillPoints: 5, holdDone: true }, T).phase, "finale");
});

test("NeuroFlux bribe wishes: a near step and the whole way, never past the target", () => {
  const w = neuroFluxBribeWishes({ faction: "Daedalus", rep: 1e6, repReqNext: 1e8, installed: 100, target: 255, levels: 40 });
  assert.equal(w.length, 2);
  assert.equal(w[0].repReq, 1e8 * Math.pow(1.14, 39));
  assert.equal(w[1].repReq, 1e8 * Math.pow(1.14, 154));
  assert.ok(w.every(x => x.faction === "Daedalus" && x.rep === 1e6));
  // Within 40 of the target: one wish.
  assert.equal(neuroFluxBribeWishes({ faction: "X", rep: 0, repReqNext: 10, installed: 240, target: 255, levels: 40 }).length, 1);
  // At the target, or already holding the rep: nothing.
  assert.deepEqual(neuroFluxBribeWishes({ faction: "X", rep: 0, repReqNext: 10, installed: 255, target: 255, levels: 40 }), []);
  assert.deepEqual(neuroFluxBribeWishes({ faction: "X", rep: 1e30, repReqNext: 10, installed: 250, target: 255, levels: 40 }), []);
  assert.deepEqual(neuroFluxBribeWishes({ faction: "", rep: 0, repReqNext: 10, installed: 0, target: 255, levels: 40 }), []);
});

test("the hold marker: this node's only", () => {
  assert.deepEqual(readHoldMarker("done@5000", 1000), { state: "done", at: 5000 });
  assert.deepEqual(readHoldMarker("running@5000\n", 1000), { state: "running", at: 5000 });
  assert.equal(readHoldMarker("done@500", 1000), null);
  assert.equal(readHoldMarker("", 1000), null);
  assert.equal(readHoldMarker("garbage", 0), null);
});

test("Steam: 98 of the game's 109, and the route in its order", () => {
  assert.equal(Object.keys(ALL_ACHIEVEMENTS).length, 109);
  assert.equal(NOT_IN_STEAM.size, 11);
  for (const id of NOT_IN_STEAM) assert.ok(ALL_ACHIEVEMENTS[id], id);
  assert.equal(STEAM_IDS.length, 98);
  for (const r of STEAM_ROUTE) assert.ok(STEAM_IDS.includes(r.id), r.id);
  // Every planned id is a real one.
  for (const id of Object.keys(ACHIEVEMENT_PLAN)) assert.ok(ALL_ACHIEVEMENTS[id], id);

  // The save of 2026-12-19: every Steam one but the six left.
  const left = ["CHALLENGE_BN10", "NEUROFLUX_255", "HACKING_100000", "BLADEBURNER_UNSPENT_100000", "INTELLIGENCE_255", "MONEY_M1B"];
  const owned = [...STEAM_IDS.filter(id => !left.includes(id)), "SF13.1", "SF14.1"];
  const p = steamProgress(owned);
  assert.equal(p.total, 98);
  assert.equal(p.held, 92);
  assert.deepEqual(p.todo.map(t => t.id), left);
  assert.equal(p.todo[0].stage, "BN10 challenge run");
  assert.equal(p.todo[1].phase, "build");
  // Not-on-Steam ones never show; a missing Steam one off the route still does.
  const p2 = steamProgress(owned.filter(id => id !== "CYBERSEC"));
  assert.equal(p2.todo.at(-1).id, "CYBERSEC");
  assert.equal(p2.todo.at(-1).stage, "not on the route");
  assert.equal(steamProgress(STEAM_IDS).todo.length, 0);
});
