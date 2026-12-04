// tools/void.js
//
// The secret "The Void" achievement (THE_VOID). Its condition in the achievements
// file is a plain `false`; the real trigger is a location: The Void, a place with
// no city, grants it the moment its page is shown (bitburner-src
// Locations/ui/SpecialLocation.tsx, case LocationName.Void). By hand you get
// there from Ishima: open the location "0x6C1" (the glitch) and stay ~25 seconds.
// By script it is one call: singularity.goToLocation finds a location by name and
// only checks the city when the location HAS one (NetscriptFunctions/Singularity.ts
// goToLocation), so "The Void" opens from anywhere.
//
// In the game since v3.0.2 (released 2026-11-30; checked against the installed
// build's own source on 2026-12-04). It is NOT one of the 98 Steam achievements
// (NotInSteam in Achievements.ts) - it shows in the in-game list only.
//
// A user-run one-shot, not part of the daemon: it moves the game's page (not your
// work - goToLocation only routes the UI), and that is your screen, not the bot's.
// Click back to wherever you were afterwards.
//
// Run:  run tools/void.js
// RAM:  1.6 base + singularity.goToLocation (5GB x the node's Singularity multiplier).

/** @param {NS} ns */
export async function main(ns) {
  const held = globalThis.gordAchievements?.ids;
  if (Array.isArray(held) && held.includes("THE_VOID")) {
    ns.tprint("void: The Void is already held - nothing to do.");
    return;
  }
  const ok = ns.singularity.goToLocation(/** @type {any} */ ("The Void"));
  ns.tprint(ok
    ? "void: opened The Void - the achievement pops within a second. Click back to where you were."
    : "void: the game refused goToLocation(\"The Void\"). The Void needs game v3.0.2 or later - " +
      "check the version on the Options page.");
}
