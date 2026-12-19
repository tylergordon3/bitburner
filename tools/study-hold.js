// tools/study-hold.js
//
// "Intelligence 255" and, with --debt, "Massive debt" ($1b in debt) in ONE hold
// at the end of a run that has nothing left to buy. Verified in bitburner-src
// v3.0.2:
//   - A university class gives 0.01 int exp a second x the venue's expMult
//     (ZB Institute: 4) x the "Improve Studying" hash multiplier (1 + 0.2 a
//     level, no cap), whatever the course (Work/ClassWork.tsx, Formulas.ts
//     calculateClassEarnings). No BitNode multiplier, no focus term.
//   - A sleeve in class hands the PLAYER its int exp x sync, after its own shock
//     (Sleeve/Work/Work.ts applySleeveGains) - so eight healthy sleeves are ~8/9
//     of the rate. Not in a run entered with disableSleeveExpAndAugmentation (the
//     BN10 challenge): there a sleeve's int exp is zeroed like the rest.
//   - Improve Studying costs 50 x (level + 1) hashes a level and is wiped by an
//     augmentation install (as is the hacknet fleet), so the whole hold is ONE
//     aug cycle, after the last install, with the fleet already bought.
//   - Classes charge per cycle with no balance check (the one way below $0), and
//     the hospital bill is capped at 10% of money (Hospital.ts) - so the debt
//     comes from the same classes: ZB Algorithms is $1,600 a second a head.
//     With income off, from $0, nine heads reach -$1b in ~19h; intelligence
//     usually gets there first (minutes to a few hours with a big fleet).
//
// Run (on home, after killall - nothing else may spend hashes or earn money):
//   run tools/study-hold.js                    report and estimate, change nothing
//   run tools/study-hold.js --go               intelligence only (free Computer Science)
//   run tools/study-hold.js --go --debt        intelligence + debt (Algorithms; gang
//                                              unassigned, corp dividends 0)
//   run tools/study-hold.js --go --debt --dump "Daedalus"
//                                              first donate ALL money to that faction
//   ... --stop-helpers                         first stop every off-home helper (the
//                                              batcher, gang, corp, hacknet, sleeves...)
//   ... --then-driver                          start early/driver.js when done
// Afterwards: killall; run /early/driver.js (or --then-driver does it).
//
// The trophy run (lib/blade-daemon.js) starts it by itself, in the daemon's
// place: --go [--debt] --stop-helpers --then-driver. On finishing it writes
// CONFIG.trophy.holdMarkerFile ("done@<ms>"), so the daemon it restarts does not
// start another hold.
//
// RAM: Singularity (travel, course, donate) + sleeve calls + hacknet hash calls,
// plus gang and corporation.issueDividends (20GB) for --debt.

import { CONFIG, helperScripts } from "../lib/config.js";
import { allServers } from "../lib/net.js";

const UPGRADE = "Improve Studying";
const TARGET_INT = 255;
const DEBT_TARGET = -1e9;
const TICK_MS = 10_000;
const ZB_EXP_MULT = 4;
const ZB_COST_MULT = 5;
const ALGORITHMS_COST = 320;   // per second, before the venue's costMult
const TRAVEL_COST = 200e3;
const RATE_WINDOW_MS = 5 * 60 * 1_000;

/** Person.calculateSkill with mult 1 (intelligence has no multiplier). */
export function intSkill(exp) {
  return Math.max(Math.floor(32 * Math.log(exp + 534.6) - 200), 1);
}

/** Int exp at which `level` is reached. */
export function intExpFor(level) {
  return Math.exp((level + 200) / 32) - 534.6;
}

/** Hashes for `count` more Improve Studying levels from `level` (HashUpgrade.getCost). */
export function studyCost(level, count = 1) {
  return 50 * (count * level + (count * (count + 1)) / 2);
}

/**
 * Hours until int exp reaches `target`, spending every hash on Improve Studying
 * as it comes. `heads` = the player (1) plus each sleeve's sync x shock share.
 * Pure; steps a minute at a time and gives up (Infinity) past `maxHours`.
 * @param {{exp: number, target: number, level: number, hashes: number,
 *          hashRate: number, heads: number, maxHours?: number}} s
 */
export function studyEtaHours(s) {
  const step = 60;
  const maxSteps = ((s.maxHours ?? 200) * 3600) / step;
  let { exp, level, hashes } = s;
  for (let i = 0; i < maxSteps; i++) {
    if (exp >= s.target) return (i * step) / 3600;
    hashes += s.hashRate * step;
    while (hashes >= studyCost(level)) { hashes -= studyCost(level); level++; }
    exp += 0.01 * ZB_EXP_MULT * (1 + 0.2 * level) * s.heads * step;
  }
  return exp >= s.target ? s.maxHours ?? 200 : Infinity;
}

/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog("ALL");
  const go = ns.args.includes("--go");
  const debt = ns.args.includes("--debt");
  const dumpAt = ns.args.indexOf("--dump");
  const dumpFaction = dumpAt >= 0 ? String(ns.args[dumpAt + 1] ?? "") : "";
  const stopHelpers = ns.args.includes("--stop-helpers");
  const thenDriver = ns.args.includes("--then-driver");
  const marker = CONFIG.trophy.holdMarkerFile;
  const E = /** @type {any} */ (ns.enums);
  const city = E.CityName.Volhaven;
  const uni = E.LocationName.VolhavenZBInstituteOfTechnology;
  const course = debt ? E.UniversityClassType.algorithms : E.UniversityClassType.computerScience;

  const noSleeveExp = ns.getResetInfo().bitNodeOptions?.disableSleeveExpAndAugmentation === true;
  let sleeves = 0;
  try { sleeves = ns.sleeve.getNumSleeves(); } catch { /* no sleeves in this run */ }
  const heads = () => {
    let h = 1;
    if (noSleeveExp) return h;
    for (let i = 0; i < sleeves; i++) {
      try { const s = ns.sleeve.getSleeve(i); h += (s.sync / 100) * ((100 - s.shock) / 100); } catch { /* skip */ }
    }
    return h;
  };
  const hashRate = () => {
    let r = 0;
    try { for (let i = 0; i < ns.hacknet.numNodes(); i++) r += ns.hacknet.getNodeStats(i).production; } catch { /* none */ }
    return r;
  };
  const level = () => { try { return ns.hacknet.getHashUpgradeLevel(/** @type {any} */ (UPGRADE)); } catch { return 0; } };
  const hashes = () => { try { return ns.hacknet.numHashes(); } catch { return 0; } };
  const intExp = () => ns.getPlayer().exp.intelligence;
  const target = intExpFor(TARGET_INT);
  const burn = ALGORITHMS_COST * ZB_COST_MULT * (1 + sleeves);

  const report = () => {
    const p = ns.getPlayer();
    const eta = studyEtaHours({ exp: p.exp.intelligence, target, level: level(), hashes: hashes(), hashRate: hashRate(), heads: heads() });
    ns.tprint(`study-hold: intelligence ${p.skills.intelligence} (exp ${ns.format.number(p.exp.intelligence)} of ${ns.format.number(target)}); ` +
      `${UPGRADE} level ${level()}, ${ns.format.number(hashes())} hashes, ${ns.format.number(hashRate())} hashes/s from ` +
      `${(() => { try { return ns.hacknet.numNodes(); } catch { return 0; } })()} servers; ${heads().toFixed(2)} heads in class` +
      `${noSleeveExp ? " (this run gives sleeves no exp - the player alone)" : ""}.`);
    ns.tprint(`study-hold: ~${Number.isFinite(eta) ? eta.toFixed(1) : ">200"}h to intelligence ${TARGET_INT} at today's hash rate.` +
      (debt ? ` Debt: $${ns.format.number(p.money)} in hand, ~$${ns.format.number(burn)}/s in class -> ` +
        `~${((Math.max(0, p.money) - DEBT_TARGET) / burn / 3600).toFixed(1)}h to -$1b.` : ""));
  };
  report();
  if (!go) {
    ns.tprint("study-hold: dry run - add --go to start (--debt for the debt too, --dump \"<faction>\" to donate everything first).");
    return;
  }
  /** Done: the marker for the trophy daemon, then the bot back if asked. */
  const finish = (/** @type {string} */ msg) => {
    ns.write(marker, `done@${Date.now()}`, "w");
    ns.tprint(`study-hold: ${msg}${thenDriver ? " Restarting the bot." : " Restart the bot: killall; run /early/driver.js"}`);
    if (thenDriver) ns.spawn(CONFIG.paths.driver, { threads: 1, spawnDelay: 2_000 });
  };
  if (!debt && ns.getPlayer().skills.intelligence >= TARGET_INT) {
    finish(`intelligence is already ${TARGET_INT}+.`);
    return;
  }
  ns.write(marker, `running@${Date.now()}`, "w");

  // Nothing else may earn money or spend hashes: the batcher, the gang and corp
  // managers, the hacknet manager (it sells hashes), the sleeve manager (it
  // would take the sleeves out of class), the trader...
  if (stopHelpers) {
    const scripts = helperScripts();
    let killed = 0;
    for (const host of allServers(ns)) {
      for (const script of scripts) {
        if (ns.scriptRunning(script, host) && ns.scriptKill(script, host)) killed++;
      }
    }
    // The batcher's worker legs are not helpers; a leg still in flight is income.
    for (const leg of [CONFIG.paths.hack, CONFIG.paths.grow, CONFIG.paths.weaken, CONFIG.paths.share]) {
      for (const host of allServers(ns)) if (ns.scriptRunning(leg, host)) ns.scriptKill(leg, host);
    }
    ns.tprint(`study-hold: stopped ${killed} helper(s) and the batcher's workers.`);
  }

  // Travel first: it costs money, and a balance below zero cannot pay for it.
  try { if (ns.getPlayer().city !== city) ns.singularity.travelToCity(city); }
  catch (e) { ns.tprint(`study-hold: could not travel to ${city}: ${String(e)}`); }
  for (let i = 0; i < sleeves; i++) {
    try { if (ns.sleeve.getSleeve(i).city !== city) ns.sleeve.travel(i, city); } catch { /* cannot pay */ }
  }

  if (debt) {
    // Give the cash away: at the end of a trophy run it is far more than classes
    // could ever burn. The named faction first, else any joined one that takes
    // donations (150 favor - every faction after a run of installs).
    const all = Math.floor(ns.getPlayer().money);
    if (all > 0) {
      const tries = [...(dumpFaction ? [dumpFaction] : []), ...(ns.getPlayer().factions ?? [])];
      let to = "";
      for (const f of tries) {
        try { if (ns.singularity.donateToFaction(/** @type {any} */ (f), all)) { to = f; break; } } catch { /* not unlocked */ }
      }
      ns.tprint(to ? `study-hold: donated $${ns.format.number(all)} to ${to}.`
        : `study-hold: no faction took a donation - carrying on with $${ns.format.number(all)} to burn.`);
    }
    // The income no script runs: gang tasks and corporation dividends.
    let unassigned = 0;
    try {
      if (ns.gang.inGang()) for (const m of ns.gang.getMemberNames()) if (ns.gang.setMemberTask(m, "Unassigned")) unassigned++;
    } catch { /* no gang API in this run */ }
    let dividendsOff = false;
    try { if (ns.corporation.hasCorporation()) { ns.corporation.issueDividends(0); dividendsOff = true; } } catch { /* private / none */ }
    ns.tprint(`study-hold: ${unassigned} gang members unassigned; corporation dividends ${dividendsOff ? "set to 0" : "untouched (none)"}.`);
  }

  /** Everyone into class, re-issued only where someone is not already in it. */
  const enrol = () => {
    let n = 0;
    try {
      const w = /** @type {any} */ (ns.singularity.getCurrentWork());
      if (w?.type === "CLASS" && w.classType === course && w.location === uni) n++;
      else if (ns.singularity.universityCourse(uni, course, false)) n++;
    } catch { /* not in Volhaven */ }
    for (let i = 0; i < sleeves; i++) {
      try {
        const t = /** @type {any} */ (ns.sleeve.getTask(i));
        if (t?.type === "CLASS" && t.classType === course && t.location === uni) { n++; continue; }
        if (ns.sleeve.setToUniversityCourse(i, uni, course)) n++;
      } catch { /* shock, wrong city */ }
    }
    return n;
  };
  const buyLevels = () => {
    let bought = 0;
    for (;;) {
      const have = hashes();
      const cost = k => ns.hacknet.hashCost(/** @type {any} */ (UPGRADE), k);
      // Largest affordable count: double past it, then bisect.
      let n = 0;
      for (let k = 1; cost(k) <= have; k *= 2) n = k;
      if (n === 0) break;
      let hi = n * 2;
      while (hi - n > 1) { const mid = Math.floor((n + hi) / 2); if (cost(mid) <= have) n = mid; else hi = mid; }
      if (!ns.hacknet.spendHashes(/** @type {any} */ (UPGRADE), "", n)) break;
      bought += n;
    }
    return bought;
  };

  const first = enrol();
  ns.tprint(`study-hold: ${first}/${1 + sleeves} in ${course} at ${uni}. Leave them there.`);
  if (first === 0) {
    // Not restarted on purpose: the trophy daemon would only start this again.
    ns.tprint("study-hold: nobody could enrol (travel failed? no money for it?) - stopped. " +
      "Fix it and run this again, or restart the bot: killall; run /early/driver.js");
    return;
  }

  /** @type {{t: number, exp: number}[]} */
  const samples = [];
  let lastMoney = ns.getPlayer().money;
  let risingWarned = false;
  let rising = 0;
  for (;;) {
    buyLevels();
    enrol();
    const p = ns.getPlayer();
    const now = Date.now();
    samples.push({ t: now, exp: p.exp.intelligence });
    while (samples.length > 2 && now - samples[0].t > RATE_WINDOW_MS) samples.shift();
    const span = (now - samples[0].t) / 1000;
    const rate = span > 0 ? (p.exp.intelligence - samples[0].exp) / span : 0;
    const left = Math.max(0, target - p.exp.intelligence);
    const intDone = p.skills.intelligence >= TARGET_INT;
    const debtDone = !debt || p.money <= DEBT_TARGET;
    ns.print(`int ${p.skills.intelligence} (${ns.format.number(p.exp.intelligence)}), ${ns.format.number(rate)}/s` +
      `${intDone ? "" : `, ~${rate > 0 ? (left / rate / 3600).toFixed(1) : "?"}h left`}, ` +
      `${UPGRADE} ${level()}, $${ns.format.number(p.money)}`);

    if (debt) {
      rising = p.money > lastMoney ? rising + 1 : 0;
      lastMoney = p.money;
      if (rising >= 6 && !risingWarned) {
        risingWarned = true;
        ns.tprint(`study-hold: the balance rose ${rising} checks in a row ($${ns.format.number(p.money)}) - some income is ` +
          "still on (a script on another host, stocks, a gang or corp). Intelligence carries on; find it for the debt.");
      }
    }
    if (intDone && debtDone) break;
    await ns.sleep(TICK_MS);
  }
  // The game checks achievements about once a second; give it a look before
  // anything can earn the balance back.
  await ns.sleep(TICK_MS);
  try { ns.singularity.stopAction(); } catch { /* nothing to stop */ }
  for (let i = 0; i < sleeves; i++) { try { ns.sleeve.setToIdle(i); } catch { /* fine */ } }
  finish(`done - intelligence ${ns.getPlayer().skills.intelligence}` +
    `${debt ? `, $${ns.format.number(ns.getPlayer().money)}` : ""}.`);
}
