// bn1/trophy.js
//
// The TROPHY run (CONFIG.moneyRunNode, the MONEY_RUN overlay in lib/config.js):
// the Bladeburner engine, lib/blade-daemon.js, played for the Steam achievements
// no node is tied to - NeuroFlux 255 (and the hacking 100,000 that comes with
// it), 100,000 unspent skill points, then intelligence 255 and $1b of debt in
// one study hold at the end (tools/study-hold.js). The phases are
// lib/trophy-logic.js; the engine runs them when cfg.trophy.enabled.
//
// The Bladeburner engine rather than the plain loop (bn1/daemon.js) because the
// skill-point bank needs the division, and The Blade's Simulacrum (SF7.3, handed
// out on joining) lets its action loop run beside the ordinary aug flow - so the
// division costs the run nothing.
//
// The bot never ends this node (backdoor.skipFinalHost, and Operation Daedalus
// is held while the campaign has nowhere to go). Started by early/driver.js
// whenever BN1 is entered as an ordinary run; by hand: killall; run /early/driver.js

import { forReset } from "../lib/config.js";
import { runBladeDaemon } from "../lib/blade-daemon.js";

/** @param {NS} ns */
export async function main(ns) {
  await runBladeDaemon(ns, forReset(ns.getResetInfo()));
}
