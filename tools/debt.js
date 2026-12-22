// tools/debt.js
//
// The "Massive debt" achievement: be $1b in debt. Everything in the game checks
// your balance before it charges you - shops, casino, stocks - except classes
// (bitburner-src v3.0.2 Work/ClassWork.tsx charges per cycle, no check). The
// dearest is Powerhouse Gym: $2,400 a second a head, so you and eight sleeves
// burn $21,600 a second and are $1b down in ~13 hours.
//
// Nothing may earn meanwhile, and an ordinary node cannot manage that. With
// Source-File 9.3 every node STARTS with a free hacknet server (Prestige.ts), and
// once the hash store is full the game sells the overflow for cash by itself
// (HacknetHelpers.tsx processAllHacknetServerEarnings) - no script involved, no
// way to turn it off, and even a small fleet makes ten times what classes burn.
// Two BN1 entries on 2026-12-21 failed on exactly that.
//
// So this has an entry of its own: BN1 with hacknet servers, gang, corporation
// and Bladeburner disabled (DEBT_ENTRY in lib/config.js). Nothing there earns, you
// start with ~$1,000, and everyone is already in Sector-12, where the gym is.
//
//   run /tools/debt.js            say what it would do, change nothing
//   run /tools/debt.js --enter    b1t_flum3 into that BN1 and start. This ENDS the
//                                 node you are in: no Source-File for it, and its
//                                 money, augs and corporation are gone. Sleeves,
//                                 intelligence and achievements stay.
//
// After the jump the game starts this script again by itself (no args), and it
// puts everyone in the gym and keeps them there. early/driver.js knows the run
// too (isDebtRun) and starts this instead of the bot, so running it by habit does
// no harm. The debt also grows while the game is closed.
//
// RAM: ~34GB (b1tflum3 16, sleeves 12); a fresh node's home is 128GB (SF9.2).

import { CONFIG, DEBT_ENTRY, isDebtRun } from "../lib/config.js";

const TARGET = -1e9;
const GYM_COST_PER_SEC = 120 * 20;   // gym base cost x Powerhouse costMult
const TICK_MS = 10_000;
// Ticks in a row the balance may rise before it is worth a warning.
const RISING_TICKS = 6;

/** Hours from `money` to -$1b with `heads` in Powerhouse. Pure. */
export function debtHours(money, heads) {
  return Math.max(0, money - TARGET) / (GYM_COST_PER_SEC * heads) / 3600;
}

/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog("ALL");
  let sleeves = 0;
  try { sleeves = ns.sleeve.getNumSleeves(); } catch { /* no sleeves in this run */ }
  const heads = 1 + sleeves;

  if (!isDebtRun(ns.getResetInfo())) {
    ns.tprint(`debt: ${heads} heads at Powerhouse Gym burn $${ns.format.number(GYM_COST_PER_SEC * heads)}/s: ` +
      `~${debtHours(0, heads).toFixed(1)}h from $0 to -$1b, in a BN${DEBT_ENTRY.node} where nothing earns.`);
    if (!ns.args.includes("--enter")) {
      ns.tprint("debt: nothing changed. Add --enter to jump there now - that ENDS this node (no Source-File, its money and augs are gone).");
      return;
    }
    ns.tprint(`debt: entering BN${DEBT_ENTRY.node} with hacknet servers, gang, corporation and Bladeburner disabled...`);
    // Kills every script, this one included; the game then runs the callback.
    ns.singularity.b1tflum3(DEBT_ENTRY.node, CONFIG.paths.debt,
      /** @type {any} */ ({ ...DEBT_ENTRY.options, sourceFileOverrides: new Map() }));
    return;
  }

  const E = /** @type {any} */ (ns.enums);
  const gym = E.LocationName.Sector12PowerhouseGym;
  const stat = E.GymType.strength;

  /** Everyone into the gym, re-issued only for whoever is not there. */
  const enrol = () => {
    let n = 0;
    const there = w => w?.type === "CLASS" && w.location === gym;
    try { if (there(ns.singularity.getCurrentWork()) || ns.singularity.gymWorkout(gym, stat, false)) n++; } catch { /* next tick */ }
    for (let i = 0; i < sleeves; i++) {
      try { if (there(ns.sleeve.getTask(i)) || ns.sleeve.setToGymWorkout(i, gym, stat)) n++; } catch { /* next tick */ }
    }
    return n;
  };

  ns.ui.openTail();
  ns.tprint(`debt: ${enrol()}/${heads} in Powerhouse Gym, ~${debtHours(ns.getPlayer().money, heads).toFixed(1)}h to -$1b. ` +
    "Leave everything alone: no driver, no crime, no hacking.");

  let last = ns.getPlayer().money;
  let rising = 0;
  while (last > TARGET) {
    await ns.sleep(TICK_MS);
    const n = enrol();
    const now = ns.getPlayer().money;
    ns.print(`$${ns.format.number(now)} | ${n}/${heads} in the gym | ~${debtHours(now, heads).toFixed(1)}h to go`);
    rising = now > last ? rising + 1 : 0;
    last = now;
    if (rising === RISING_TICKS) {
      ns.tprint(`debt: the balance is RISING ($${ns.format.number(now)}) - something is earning. Is another script running? (\`ps\`, \`killall\`, then run this again.)`);
    }
  }
  // Everyone stays in the gym: the balance only sinks further, so the game's own
  // check (about once a second) cannot miss it.
  ns.tprint(`debt: $${ns.format.number(last)} - "Massive debt" should have popped. That was the last one.`);
}
