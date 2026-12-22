// lib/trophy-logic.js
//
// Pure decisions behind the TROPHY RUN (CONFIG.moneyRunNode + the MONEY_RUN
// overlay in lib/config.js, played by bn1/trophy.js on the Bladeburner engine).
// No Netscript - 0GB to import, unit-tested in tests/trophy.test.mjs.
//
// The run collects the Steam achievements no BitNode is tied to, in one node:
//   1. BUILD   - an ordinary run on the Bladeburner engine (The Blade's Simulacrum,
//                from SF7.3, lets Bladeburner run beside the aug flow) with the
//                corporation as the money engine. Once every real aug is owned,
//                NeuroFlux levels are bought with reputation from corp bribes
//                (neuroFluxBribeWishes) and installed in batches until level 255
//                is INSTALLED - which, with every hacking aug, is ~x370 on
//                hacking: 100,000 then wants only ~2.4m hacking exp (v3.0.2 data).
//   2. FINALE  - no more installs or aug buying (the study multiplier and the
//                hacknet fleet die with an install). The fleet is bought out, every
//                hash goes to Improve Studying, the player studies at ZB while
//                Bladeburner banks 100,000 unspent skill points (bladeburner.
//                skillPointBank: Operation Daedalus held, every 3 rank a point).
//   3. HOLD    - tools/study-hold.js: the player and every sleeve in class until
//                intelligence 255, then the bot is
//                restarted. Waits for hacking 100,000 and the skill-point bank,
//                each for at most its own patience (trophy.hackingWaitMs /
//                bankWaitMs) - the bank may come after the hold, since nothing in
//                the hold or after it installs.
//   4. DEBT    - only $1b of debt is left, and this node cannot get it: its hacknet
//                servers earn by themselves (tools/debt.js has why). The daemon says
//                so; `run /tools/debt.js --enter` jumps to the entry that can.

export const TROPHY = {
  neuroFlux: "NEUROFLUX_255",
  hacking: "HACKING_100000",
  bank: "BLADEBURNER_UNSPENT_100000",
  intelligence: "INTELLIGENCE_255",
  debt: "MONEY_M1B",
};

/**
 * Where the trophy run stands. Pure.
 * @param {{nfLevel: number, hacking: number, intelligence: number,
 *          skillPoints: number | null, held: Set<string> | null,
 *          finaleSince: number, now: number, holdDone: boolean}} s
 *   nfLevel     - NeuroFlux Governor level INSTALLED (getResetInfo().ownedAugs)
 *   held        - achievements held (lib/achievements.js), null = not read yet
 *   finaleSince - when the finale was first seen this run (0 = not yet)
 *   holdDone    - tools/study-hold.js wrote its done marker this node
 * @param {{neuroFluxLevel: number, hackingLevel: number, intelligenceLevel: number,
 *          skillPointBank: number, hackingWaitMs: number, bankWaitMs: number}} T
 * @returns {{phase: "build" | "finale" | "hold" | "debt" | "done", waiting: string[]}}
 */
export function trophyPhase(s, T) {
  const has = id => s.held?.has(id) === true;
  const nfDone = has(TROPHY.neuroFlux) || s.nfLevel >= T.neuroFluxLevel;
  if (!nfDone) return { phase: "build", waiting: [`NeuroFlux ${s.nfLevel}/${T.neuroFluxLevel}`] };

  const hackDone = has(TROPHY.hacking) || s.hacking >= T.hackingLevel;
  const bankDone = has(TROPHY.bank) || (s.skillPoints ?? 0) >= T.skillPointBank;
  const intDone = has(TROPHY.intelligence) || s.intelligence >= T.intelligenceLevel;
  const waiting = [];
  if (!hackDone) waiting.push(`hacking ${s.hacking}/${T.hackingLevel}`);
  if (!bankDone) waiting.push(`skill points ${s.skillPoints ?? "?"}/${T.skillPointBank}`);
  if (intDone || s.holdDone) {
    if (waiting.length) return { phase: "finale", waiting };
    return { phase: has(TROPHY.debt) ? "done" : "debt", waiting };
  }

  const waited = s.finaleSince > 0 ? s.now - s.finaleSince : 0;
  const ready = (hackDone || waited >= T.hackingWaitMs) && (bankDone || waited >= T.bankWaitMs);
  return { phase: ready ? "hold" : "finale", waiting };
}

/**
 * The reputation to bribe for NeuroFlux once nothing else is left to buy: the
 * requirement `levels` levels on (each level is x1.14 - CONSTANTS.
 * NeuroFluxGovernorLevelMult), and the one for the whole way to the target.
 * Two steps, so a corp whose bribe allowance cannot pay for the far one yet still
 * buys the near one (lib/corp-lib.js bribePlan skips a wish it cannot afford). Pure.
 * @param {{faction: string, rep: number, repReqNext: number, installed: number,
 *          target: number, levels: number}} o
 * @returns {{faction: string, rep: number, repReq: number}[]}
 */
export function neuroFluxBribeWishes(o) {
  const left = Math.max(0, o.target - o.installed);
  if (!(left > 0) || !(o.repReqNext > 0) || !o.faction) return [];
  const steps = [...new Set([Math.min(o.levels, left), left])].filter(k => k > 0);
  return steps
    .map(k => ({ faction: o.faction, rep: o.rep, repReq: o.repReqNext * Math.pow(1.14, k - 1) }))
    .filter(w => w.repReq > w.rep);
}

/** The study-hold marker's content, read back (`done@<ms>` / `running@<ms>`). Pure. */
export function readHoldMarker(text, nodeStart) {
  // match, not RegExp#exec: the static RAM analyzer bills any `exec` as ns.exec.
  const m = String(text ?? "").trim().match(/^(done|running)@(\d+)/);
  if (!m) return null;
  const at = Number(m[2]);
  // A marker from an earlier node means nothing here.
  if (!(at >= (nodeStart ?? 0))) return null;
  return { state: m[1], at };
}
