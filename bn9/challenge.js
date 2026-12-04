// bn9/challenge.js
//
// BN9's CHALLENGE run ("finish BN9 without hacknet servers" - CHALLENGE[9] in
// lib/config.js): the Bladeburner engine, lib/blade-daemon.js, finishing through
// the black ops. bn9/daemon.js is the ordinary run and IS the hacknet economy,
// so it cannot serve here; the plain daemon (bn1/daemon.js) was tried first and
// stalled on the hacking finish - 112 hours in, hacking 1,459 of the 6,000 the
// world daemon wants (HackingLevelMultiplier 0.5 on HackExpGain 0.05).
//
// What BN9 leaves almost alone is Bladeburner (bitburner-src v3.0.2
// BitNode.tsx): BladeburnerRank 0.9 and BladeburnerSkillCost 1.2, against combat
// levels at 0.45. With Source-Files 6 and 7 the division is open here, 7.3 hands
// out The Blade's Simulacrum on joining, and destroyW0r1dD43m0n takes the black
// ops in place of the hacking requirement. The challenge's own condition is only
// about hacknet money (none earned, none spent), which the BitNode option the
// run was entered with already guarantees.
//
// Everything the run does differently from BN9 proper is the challenge overlay
// in CHALLENGE[9].config, so this resolves with forReset - as do the helpers the
// engine places (lib/bladeburner.js, lib/blade-upkeep.js, lib/sleeves.js).
//
// The same run banks 100,000 unspent skill points before Operation Daedalus
// (bladeburner.skillPointBank) - see lib/blade-daemon.js bankPending.
//
// Started by early/driver.js; by hand: killall; run /early/driver.js

import { forReset } from "../lib/config.js";
import { runBladeDaemon } from "../lib/blade-daemon.js";

/** @param {NS} ns */
export async function main(ns) {
  await runBladeDaemon(ns, forReset(ns.getResetInfo()));
}
