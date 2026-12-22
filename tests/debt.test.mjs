// tests/debt.test.mjs
// The "Massive debt" entry: tools/debt.js, DEBT_ENTRY / isDebtRun, and the
// driver leaving the bot off in that run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CONFIG, DEBT_ENTRY, isDebtRun, isChallengeRun, helperScripts } from "../lib/config.js";
import { main as debt, debtHours } from "../tools/debt.js";
import { main as driver } from "../early/driver.js";

const DEBT_RESET = { currentNode: 1, lastNodeReset: 0, bitNodeOptions: { ...DEBT_ENTRY.options, restrictHomePCUpgrade: false, sourceFileOverrides: new Map() } };
const PLAIN_RESET = { currentNode: 1, lastNodeReset: 0, bitNodeOptions: { disableHacknetServer: false, sourceFileOverrides: new Map() } };
const GYM = "Powerhouse Gym";

/** Only what tools/debt.js may touch: any other call throws. */
function fakeNs({ reset, args = [], money = 1262, sleeves = 8 }) {
  const at = { player: null, sleeves: Array(sleeves).fill(null) };
  const log = { flume: [], tprint: [], orders: 0, ticks: 0 };
  const ns = {
    args, disableLog() {}, print() {}, tprint: m => log.tprint.push(m),
    format: { number: n => String(n) }, ui: { openTail() {} },
    enums: { LocationName: { Sector12PowerhouseGym: GYM }, GymType: { strength: "str" } },
    getResetInfo: () => reset,
    getPlayer: () => ({ money }),
    async sleep(ms) {
      log.ticks++;
      const heads = [at.player, ...at.sleeves].filter(w => w?.location === GYM).length;
      money -= heads * 2400 * ms / 1000;
      ns.onTick?.(at, log.ticks);
    },
    singularity: {
      b1tflum3: (...a) => log.flume.push(a),
      getCurrentWork: () => at.player,
      gymWorkout: (location, classType, focus) => { assert.equal(focus, false); log.orders++; at.player = { type: "CLASS", location, classType }; return true; },
    },
    sleeve: {
      getNumSleeves: () => sleeves,
      getTask: i => at.sleeves[i],
      setToGymWorkout: (i, location, classType) => { log.orders++; at.sleeves[i] = { type: "CLASS", location, classType }; return true; },
    },
  };
  return { ns, log, at, money: () => money };
}

test("outside its own entry debt.js changes nothing without --enter", async () => {
  const f = fakeNs({ reset: PLAIN_RESET });
  await debt(f.ns);
  assert.equal(f.log.flume.length, 0);
  assert.equal(f.log.orders, 0);
});

test("--enter jumps to a BN1 without hacknet servers and calls this script back", async () => {
  const f = fakeNs({ reset: PLAIN_RESET, args: ["--enter"] });
  await debt(f.ns);
  assert.equal(f.log.flume.length, 1);
  const [node, callback, options] = f.log.flume[0];
  assert.equal(node, 1);
  assert.equal(callback, "/tools/debt.js");
  assert.equal(options.disableHacknetServer, true);
  assert.ok(options.sourceFileOverrides instanceof Map, "the game throws without a Map");
  // What it enters is what it (and the driver) then recognise; no challenge run.
  const landed = { currentNode: node, bitNodeOptions: options };
  assert.equal(isDebtRun(landed), true);
  assert.equal(isChallengeRun(landed), false);
});

test("in the debt run: no args needed, nine heads to -$1b in ~13h, strays put back", async () => {
  const f = fakeNs({ reset: DEBT_RESET });
  // An hour in, the player is taken off the gym and a sleeve onto something else.
  f.ns.onTick = (at, n) => { if (n === 360) { at.player = null; at.sleeves[3] = { type: "CRIME" }; } };
  await debt(f.ns);
  assert.ok(f.money() <= -1e9);
  assert.equal(f.log.orders, 9 + 2);
  const hours = f.log.ticks * 10 / 3600;
  assert.ok(hours > 12.8 && hours < 13, `${hours}h`);
  assert.ok(Math.abs(hours - debtHours(1262, 9)) < 0.05);
  assert.equal(f.log.flume.length, 0);
});

test("isDebtRun: only the entry itself", () => {
  assert.equal(isDebtRun(DEBT_RESET), true);
  assert.equal(isDebtRun(PLAIN_RESET), false);
  assert.equal(isDebtRun({ ...DEBT_RESET, currentNode: 9 }), false);
  // BN9's challenge disables hacknet servers alone.
  assert.equal(isDebtRun({ currentNode: 1, bitNodeOptions: { disableHacknetServer: true } }), false);
  assert.equal(isDebtRun(null), false);
  assert.ok(!helperScripts().includes(CONFIG.paths.debt), "the driver must not stop it as a stale helper");
});

test("the driver starts debt.js there, and not one thing that earns", async () => {
  const runs = [];
  // Any call beyond these is the bot booting: the Proxy throws on it.
  const ns = new Proxy({
    disableLog() {}, tprint() {}, getResetInfo: () => DEBT_RESET,
    run: (...a) => { runs.push(a); return 7; },
  }, { get(t, k) { if (k in t) return t[k]; throw new Error(`driver touched ns.${String(k)}`); } });
  await driver(ns);
  assert.deepEqual(runs, [["/tools/debt.js", { threads: 1, preventDuplicates: true }]]);
});
