// lib/blade-daemon.js
//
// The strategy shared by the two Bladeburner nodes - bn6/daemon.js and
// bn7/daemon.js are each a few lines on top of this. The skeleton is still
// lib/daemon-core.js (runDaemon + decideAugFlow); what this file owns is HOW a
// Bladeburner node spends the player's work slot and when it ends.
//
// Both nodes cut hacking hard (HackingLevelMultiplier 0.35, reduced hack exp and
// server money) and double the world daemon's hacking requirement, so the usual
// finish is a very long way off. What they hand you instead is the BLADEBURNER
// division:
//   - contracts pay money; every success pays RANK (x0.6 in both nodes)
//   - rank pays Bladeburners faction reputation (its augs are the node's best,
//     The Blade's Simulacrum among them) and skill points
//   - rank gates the black ops, and the last one - Operation Daedalus - ends
//     the BitNode without going near w0r1d_d43m0n
//   - rank and skills survive aug installs (only a new BitNode resets them)
// So the player's work slot belongs to Bladeburner. The work itself runs in two
// off-home helpers (every ns.bladeburner.* call is 4GB): lib/bladeburner.js, the
// action loop, placed AHEAD of the sleeve manager (priorityHelpers), and
// lib/blade-upkeep.js for skills / city / the faction join. Sleeves (SF10) work
// for the division too - see lib/sleeves.js's Bladeburner mode.
//
// ── Who gets the work slot ───────────────────────────────────────────────────
// A Bladeburner action and ordinary work cancel each other, so the daemon
// decides each tick and publishes gordBladeControl.allow (see lib/bladeburner.js):
//   1. Before the division exists: gym to 100 in every combat stat, then join.
//   2. The Blade's Simulacrum installed: both at once - the helper runs actions,
//      and the slot runs the ordinary aug flow (decideAugFlow) alongside.
//   3. Action loop not running yet (waiting for RAM): the ordinary aug flow, so
//      the slot never idles.
//      In 2 and 3, combat under the join gate (every install resets it) is
//      trained first - the gym while affordable, else crime.
//   4. Otherwise Bladeburner - lent out only while it RESTS (stamina recovers
//      passively whatever the slot does), to faction work for the best aug that
//      isn't from the Bladeburners faction.
// Rep for those other factions is stamped as the faction grind each tick
// (recordFactionWork) so a sleeve that isn't on Bladeburner work can mirror it.
//
// ── Finishing ────────────────────────────────────────────────────────────────
// plannedNextBN is the shared plan (lib/daemon-lib.js plannedNextNode): a daemon
// arg wins (`run bn7/daemon.js 8`); otherwise the campaign order in lib/config.js
// decides - BN7 is on it up to SF7.3, the level that hands out The Blade's
// Simulacrum for free - and 0 means halt for a manual choice. While halted -
// or while the HUD's FINISH is off - the action loop runs every black op EXCEPT
// Operation Daedalus and announces that it's ready. With both unlocked it runs
// Daedalus, and the daemon then launches lib/finish-bn.js in "blade" mode, whose
// destroyW0r1dD43m0n accepts a full black-op record in place of the backdoor.

import {
  maybeAutoTravelForReadyFaction,
  trainCombatIfNeeded,
  clearFactionWork,
  recordFactionWork,
  updateRepRate,
} from "./player-actions.js";
import { getAllAugCandidates, getMoneyHoardGoal, hoardWithinReach, holdAugTarget, liveStockBook } from "./aug-targets.js";
import { emitEvent } from "./events.js";
import {
  maybeBuyInfra,
  maybeSetupGang,
  startBestFactionWork,
  gangFactionName,
  autoFinishEnabled,
  ensureHelper,
  plannedNextNode,
} from "./daemon-lib.js";
import { runDaemon, decidePrelude, decideAugFlow, decideNoTarget, applyCorpSeedHold } from "./daemon-core.js";
import { holdInstallForFinish, neverInstall, skillBankPending } from "./bladeburner-logic.js";
import { heldAchievements } from "./capabilities.js";
import { trophyPhase, readHoldMarker } from "./trophy-logic.js";

/**
 * Run a Bladeburner node's daemon. `cfg` is forNode(6) or forNode(7); the
 * differences between the two nodes are entirely in lib/config.js.
 * @param {NS} ns @param {any} cfg
 */
export async function runBladeDaemon(ns, cfg) {
  const d = new BladeDaemon(cfg);
  // The helpers resolve their own tuning with forNode(), so they need the node
  // number - without it they'd run on CONFIG's defaults and BITNODE[n].bladeburner
  // (BN7's skill weights) would never apply. Passed as an exec arg like every
  // other helper's; the daemon pays for getResetInfo anyway.
  const node = ns.getResetInfo().currentNode;
  // The core reads cfg.augs.install each tick for its install decision; this
  // view swaps in a policy that never installs while the finishing stretch is
  // on (BladeDaemon.installPolicy) - the shared resolved config is untouched.
  const coreCfg = { ...cfg, get augs() { return d.installPolicy(cfg.augs); } };
  await runDaemon(ns, {
    cfg: coreCfg,
    self: cfg.paths.daemon,
    plannedNextBN: ns => d.plannedNextBN(ns),
    setupGang: ns => d.maybeSetupGang(ns),
    decide: ns => d.decideNextPriority(ns),
    // The action loop is the node's engine: placed before the sleeve manager and
    // required (a warning if nothing has room). Upkeep can wait for a host.
    priorityHelpers: [
      { script: cfg.paths.bladeburner, optional: false, args: [node], host: cfg.bladeburner.host },
      { script: cfg.paths.bladeUpkeep, optional: true, args: [node] },
    ],
    // Sleeves are a real part of the engine here (attempt generation + contracts),
    // so a manager that can't find a host is worth a warning.
    sleevesOptional: false,
    afterDecide: (ns, state) => d.afterDecide(ns, state),
    statusLine: ns => d.statusLine(ns),
  });
}

class BladeDaemon {
  /** @param {any} cfg */
  constructor(cfg) {
    this.cfg = cfg;
    this.BL = cfg.bladeburner;
    this.GANG = cfg.gang;
    this.HACKING_FACTIONS = new Set(cfg.factions.hackingFocused);
    // The work-slot handshake with lib/bladeburner.js: set once this tick's
    // decision has handed the slot to ordinary work.
    this._slotClaimed = false;
    this._finishAllowed = false;
    // Installs held for the finishing stretch (holdInstallForFinish), and the
    // never-install policy the core sees meanwhile (built once per source).
    this._installHeld = false;
    this._heldAugs = /** @type {{from: any, key: string, view: any} | null} */ (null);
    // The skill-point bank's hold on the last black op (bankPending): latched
    // off once it has let go, the two clocks it runs on, and the status line's
    // note while it holds.
    this._bankDone = false;
    this._banking = false;
    this._bankFullSince = 0;
    this._bankHeldSince = 0;
    this._bankNote = "";
    // The trophy run (cfg.trophy - lib/trophy-logic.js): this tick's phase, and
    // whether installs and aug buying are frozen for it (finale and after).
    this.T = cfg.trophy ?? { enabled: false };
    this._trophy = /** @type {{phase: string, waiting: string[]} | null} */ (null);
    this._trophyFrozen = false;
    this._holdLaunched = false;
  }

  /**
   * Is the finish waiting on the skill-point bank (bladeburner.skillPointBank -
   * the "100,000 unspent skill points" achievement)? While it is, the daemon
   * tells the action loop the node may NOT finish yet: Operation Daedalus is
   * then held when it comes up, lib/blade-upkeep.js stops spending below the
   * bank (it banks only once Daedalus is ready and held), and rank goes on
   * paying a point per three until the bank is full. Then - or when the
   * achievement is already held, or the hold has outlasted
   * skillPointBankMaxMs - it lets go for good (latched: the points are spent
   * again the moment Daedalus is released, and that must not start a new hold).
   * @param {NS} ns @param {any} blade - the action loop's fresh state, or null
   * @returns {boolean}
   */
  bankPending(ns, blade) {
    const BL = this.BL;
    this._bankNote = "";
    if (!(BL.skillPointBank > 0) || this._bankDone) return false;
    const now = Date.now();
    const up = globalThis.gordBladeUpkeep;
    const points = up?.joined && typeof up.skillPoints === "number" && now - (up.updatedAt ?? 0) <= BL.controlStaleMs
      ? up.skillPoints
      : null;
    const full = points != null && points >= BL.skillPointBank;
    this._bankFullSince = full ? this._bankFullSince || now : 0;
    this._bankHeldSince = blade?.finalHeld ? this._bankHeldSince || now : 0;
    const held = heldAchievements(globalThis.gordAchievements, ns.getResetInfo());
    const verdict = skillBankPending({
      achieved: held ? held.has(BL.skillPointBankAchievement) : null,
      points,
      fullMs: full ? now - this._bankFullSince : 0,
      heldMs: this._bankHeldSince ? now - this._bankHeldSince : 0,
    }, { bank: BL.skillPointBank, graceMs: BL.skillPointBankGraceMs, maxMs: BL.skillPointBankMaxMs });
    if (!verdict.pending) {
      this._bankDone = true;
      // Only worth a line when the hold was real (not "already held" at boot).
      if (this._bankHeldSince || full) {
        ns.tprint(`Skill-point bank released (${verdict.reason}) - Operation Daedalus may run.`);
        emitEvent(`[blade] Skill-point bank released (${verdict.reason})`, "sys");
      }
      return false;
    }
    if (blade?.finalHeld) {
      const fmt = n => ns.format.number(n, 1);
      const rate = blade.best?.rate ?? 0;   // expected rank per ms on the best action
      const left = Math.max(0, BL.skillPointBank - (points ?? 0));
      const eta = rate > 0 && points != null ? ` (~${((left * 3) / rate / 3_600_000).toFixed(1)}h of rank)` : "";
      this._bankNote = `, banking skill points ${points != null ? fmt(points) : "?"}/${fmt(BL.skillPointBank)} before Daedalus${eta}`;
    }
    return true;
  }

  /**
   * The aug section the core installs by: the node's own, or - while installs
   * are held for the finish - the same with every install trigger out of reach.
   * An install keeps rank and skills but puts every stat back to 1, and the
   * last black ops are a wall of difficulty 50k-80k that the stats carry, so a
   * reset there costs hours the new augs never repay before the node ends.
   * (The Red Pill trigger stays: these nodes never queue it.)
   * @param {any} augs
   */
  installPolicy(augs) {
    const frozen = this._trophyFrozen;
    if (!this._installHeld && !frozen) return augs;
    // The trophy finale freezes buying too: nothing installs again, so an aug
    // bought now buys nothing (lib/daemon-lib.js buyAugs, policy.buy).
    const key = frozen ? "trophy" : "finish";
    if (this._heldAugs?.from !== augs || this._heldAugs.key !== key) {
      const install = frozen ? { ...neverInstall(augs.install), buy: false } : neverInstall(augs.install);
      this._heldAugs = { from: augs, key, view: { ...augs, install } };
    }
    return this._heldAugs.view;
  }

  /**
   * The BitNode to enter once the node is won (0 = halt for manual selection).
   * (getResetInfo is 1GB, already paid by the core.)
   * @param {NS} ns
   */
  plannedNextBN(ns) {
    return plannedNextNode(ns, this.cfg);
  }

  /**
   * Found a gang the moment we're eligible (lib/daemon-lib.js maybeSetupGang).
   * Never ground toward: sleeve crime karma gets there on its own, and the
   * player's slot is Bladeburner's. Same as BN9's.
   * @param {NS} ns
   */
  maybeSetupGang(ns) {
    return maybeSetupGang(ns, this.GANG);
  }

  // ── The trophy run (cfg.trophy, lib/trophy-logic.js) ─────────────────────────

  /**
   * This tick's trophy phase, and what it switches: installs and aug buying
   * frozen from the finale on (installPolicy), and the hacknet hints - every
   * hash to Improve Studying, the fleet bought out - in the finale. The finale's
   * start is kept per node on globalThis, so a restarted daemon keeps counting
   * its patience from the same moment.
   * @param {NS} ns
   */
  updateTrophy(ns) {
    const T = this.T;
    const reset = ns.getResetInfo();
    const now = Date.now();
    const up = globalThis.gordBladeUpkeep;
    const points = up?.joined && typeof up.skillPoints === "number" && now - (up.updatedAt ?? 0) <= this.BL.controlStaleMs
      ? up.skillPoints : null;
    const player = ns.getPlayer();
    const since = globalThis.gordTrophyFinaleSince;
    const finaleSince = since?.node === reset.lastNodeReset ? since.at : 0;
    const marker = readHoldMarker(ns.read(T.holdMarkerFile), reset.lastNodeReset);
    const t = trophyPhase({
      nfLevel: reset.ownedAugs?.get(this.cfg.augs.neuroFlux) ?? 0,
      hacking: player.skills.hacking,
      intelligence: player.skills.intelligence,
      skillPoints: points,
      held: heldAchievements(globalThis.gordAchievements, reset),
      finaleSince,
      now,
      holdDone: marker?.state === "done",
    }, T);
    const frozen = t.phase !== "build";
    if (frozen && !finaleSince) {
      globalThis.gordTrophyFinaleSince = { node: reset.lastNodeReset, at: now };
      ns.tprint(`Trophy run: NeuroFlux ${T.neuroFluxLevel} is installed - no more installs. Finale: hacknet fleet, ` +
        "every hash to Improve Studying, Bladeburner banking skill points, then the study hold.");
      emitEvent("[trophy] Finale: no more installs", "sys");
    }
    if (this._trophy?.phase !== t.phase && t.phase === "debt") {
      ns.tprint(`Trophy run: only the $1b of debt is left, and it cannot be had here - this node's hacknet servers earn by themselves. ` +
        `killall; run ${this.cfg.paths.debt} --enter (ends this node, ~13h in a BN1 where nothing earns).`);
      emitEvent("[trophy] Only the debt is left: run tools/debt.js --enter", "sys");
    }
    if (this._trophy?.phase !== t.phase) ns.print(`Trophy phase: ${t.phase}${t.waiting.length ? ` (${t.waiting.join(", ")})` : ""}`);
    this._trophy = t;
    this._trophyFrozen = frozen;
    // For the HUD's ACHIEVE tab (ui/achievements.js): which stage is live.
    globalThis.gordTrophyState = { ...t, node: reset.lastNodeReset, updatedAt: now };
    // Only the finale has hints; before it the fleet pays its way like anywhere.
    globalThis.gordHashHints = frozen ? { ...T.hashHints, updatedAt: now } : null;
  }

  /**
   * The finale's work slot: a free course at ZB (the best int exp per second;
   * intelligence is the same for every course). Null when it can't be had.
   * @param {NS} ns
   */
  trophyStudy(ns) {
    const s = ns.singularity;
    const E = /** @type {any} */ (ns.enums);
    const uni = E.LocationName.VolhavenZBInstituteOfTechnology;
    const course = E.UniversityClassType.computerScience;
    // Only called with the Simulacrum: the slot is not claimed (as in the
    // ordinary flow beside it), so the action loop keeps going.
    const work = /** @type {any} */ (s.getCurrentWork());
    if (!(work?.type === "CLASS" && work.location === uni)) {
      try {
        if (ns.getPlayer().city !== E.CityName.Volhaven) s.travelToCity(E.CityName.Volhaven);
        if (!s.universityCourse(uni, course, false)) return null;
      } catch { return null; }
    }
    return { action: "Trophy: studying", detail: `intelligence at ${uni} while Bladeburner banks (Simulacrum)` };
  }

  /**
   * The hold: tools/study-hold.js in this daemon's place (ns.spawn ends this
   * script and starts it once the RAM is free). It stops every helper, holds
   * until intelligence 255, writes its done marker and
   * starts early/driver.js again - which brings this daemon back, in the
   * finale or done. Once per process.
   * @param {NS} ns
   */
  launchTrophyHold(ns) {
    if (this._holdLaunched) return;
    this._holdLaunched = true;
    const T = this.T;
    const args = ["--go", "--stop-helpers", "--then-driver"];
    ns.tprint(`Trophy run: starting the study hold - ${T.holdScript} ${args.join(" ")}. The bot restarts itself when it is done.`);
    emitEvent("[trophy] Study hold started", "sys");
    ns.spawn(T.holdScript, { threads: 1, spawnDelay: 2_000 }, ...args);
  }

  // ── The work-slot handshake with lib/bladeburner.js ─────────────────────────

  /**
   * Publish who owns the player's slot. Called with false the moment the daemon is
   * about to issue ordinary work (so the action loop can't start an action over
   * it), and once more after the decision with the final answer.
   */
  publishControl(allow) {
    globalThis.gordBladeControl = { allow, finishAllowed: this._finishAllowed, banking: this._banking, at: Date.now() };
  }

  claimSlot() {
    this._slotClaimed = true;
    this.publishControl(false);
  }

  releaseSlot() {
    this._slotClaimed = false;
    this.publishControl(true);
  }

  /** The action loop's published state, or null when it isn't running/fresh. */
  bladeState() {
    const b = globalThis.gordBladeState;
    if (!b?.joined || Date.now() - (b.updatedAt ?? 0) > this.BL.controlStaleMs) return null;
    return b;
  }

  /** @param {NS} ns */
  hasSimulacrum(ns) {
    return ns.singularity.getOwnedAugmentations(false).includes(this.BL.simulacrumAug);
  }

  /**
   * Two targets instead of one. `target` is what the node is working toward
   * overall (HUD, server budget): anything buyable now, else the best Bladeburners
   * aug - its rep comes from rank, which the slot is earning anyway - else the head
   * of the value ranking. `repTarget` is the best aug whose rep needs ordinary
   * faction work (not Bladeburners, not the gang's passive faction, not any other
   * faction that offers no work - the Church of the Machine God is the only one
   * joined in the first minutes of BN13): the rest phases' job.
   * @param {NS} ns
   */
  pickTargets(ns) {
    const candidates = getAllAugCandidates(ns);
    const gangFaction = gangFactionName(ns);
    const bladeAug = candidates.find(c => c.faction === this.BL.faction);
    const target = candidates.find(c => c.canBuy) ?? bladeAug ?? candidates[0] ?? null;
    const repTarget = candidates.find(
      c => c.faction !== this.BL.faction && c.faction !== gangFaction && !c.passive && c.repMissing > 0
    ) ?? null;
    // The rest phases work toward this one, and it is rarely the head of the
    // list - so it needs its own hold against the ranking's tick-to-tick noise.
    holdAugTarget("rep", repTarget);
    return { target, repTarget };
  }

  /**
   * The ordinary (BN4-style) use of the slot, for when it isn't Bladeburner's -
   * Simulacrum installed, or the action loop not placed yet. decideAugFlow would
   * try to "work" for the Bladeburners faction (it offers no work - its rep is
   * rank), so a Bladeburners target is swapped for the rep target, or idle work.
   * So is a target that is affordable right now: buying it is buyAugs' job (this
   * same tick, or once the trader has raised the cash), and decideAugFlow's
   * "Ready to Purchase" issues no work - in BN14.1 that left a Homicide started
   * hours earlier running for the rest of the run while the rep target waited.
   * @param {NS} ns @param {any} c
   */
  async ordinaryFlow(ns, { target, repTarget, opportunities, infra }, note) {
    const bladeRepOnly = target && target.faction === this.BL.faction && target.repMissing > 0;
    const t = bladeRepOnly || target?.canBuy ? repTarget : target;
    const state = t
      ? await decideAugFlow(ns, { cfg: this.cfg, target: t, infra, opportunities, incomeLabel: "Bladeburner/hacking income" })
      : await decideNoTarget(ns, { opportunities, infra });
    return note ? { ...state, detail: `${state.detail} | ${note}` } : state;
  }

  // ── Strategy ─────────────────────────────────────────────────────────────────

  /** @param {NS} ns */
  async decideNextPriority(ns) {
    const BL = this.BL;
    this._slotClaimed = false;
    const fin = this.bladeState();
    // The run means to finish (a next node is planned, FINISH is on) - but the
    // last black op waits while the skill-point bank is still filling.
    const finishPlanned = this.plannedNextBN(ns) > 0 && autoFinishEnabled(ns);
    this._banking = finishPlanned && this.bankPending(ns, fin);
    this._finishAllowed = finishPlanned && !this._banking;
    // Installs are held for the finish the run MEANS to make: the bank's hold is
    // part of the finishing stretch, not a reason to reset the stats under it.
    const held = !!fin && BL.installHoldRank > 0 && holdInstallForFinish(
      { rank: fin.rank ?? 0, done: fin.blackOps?.done ?? 0, finishAllowed: finishPlanned },
      { holdRank: BL.installHoldRank, unlockedAhead: BL.installHoldBlackOps },
    );
    if (held !== this._installHeld) {
      ns.print(held ? `Installs held: the black ops that finish the node are in reach (rank ${ns.format.number(fin?.rank ?? 0)}).` : "Installs released.");
      if (held) emitEvent("[blade] Installs held for the finish", "sys");
    }
    this._installHeld = held;
    // For any install path that does not read augs.install (see installPolicy).
    // Stamped: globalThis outlives the BitNode, so a reader treats an old stamp
    // (this daemon gone - the node finished) as no hold.
    globalThis.gordInstallHold = held ? { reason: "Bladeburner finish", at: Date.now() } : null;
    if (this.T.enabled) this.updateTrophy(ns);
    clearFactionWork();

    const opportunities = decidePrelude(ns);

    // Travel is instant and touches neither kind of work. Not in the trophy
    // finale: it heads home to Sector-12 when nothing is ready, and the slot
    // studies at ZB in Volhaven then (trophyStudy) - every tick would undo it.
    const autoTravel = this._trophyFrozen ? null : await maybeAutoTravelForReadyFaction(ns, opportunities);
    if (autoTravel) return { ...autoTravel, target: null, infra: null };

    const { target, repTarget } = this.pickTargets(ns);
    // Keep an ETA for the rep target too (decidePrelude only samples the main one).
    if (repTarget) updateRepRate(ns, repTarget.faction);

    // Money-gated endgame invites: hold cash once every other requirement is met
    // - but only a hold that income can fill within the install policy's own
    // patience (augs.install.timeTriggerMs). The floor stops every purchase under
    // it AND every install (maybeInstall), and unlike BN9/BN10 this daemon raises
    // it next to a live aug target, on nodes that pay a fraction of normal: a
    // $75b-$150b gate out of income's reach would freeze the aug pipeline for good.
    // The stock book counts toward it: the trader sells to hold the floor.
    const hoard = getMoneyHoardGoal(ns);
    const hold = hoardWithinReach(hoard, globalThis._incomeRatePerMs ?? 0, this.cfg.augs.install.timeTriggerMs,
      liveStockBook(ns.getResetInfo()));
    // ...and the corporation's seed where the node holds for one (the trophy
    // run; lib/daemon-core.js corpSeedHold) - the larger of the two.
    const seed = applyCorpSeedHold(ns, this.cfg, ns.getResetInfo());
    globalThis.gordMoneyFloor = Math.max(hold ? hoard.money : 0, seed ? seed.money : 0);

    const infra = await maybeBuyInfra(ns, target);

    // 1. No division yet: the gym to the join gate, then join.
    if (!ns.bladeburner.inBladeburner()) {
      this.claimSlot();
      // A debt is fine on the way to the join gate: contracts pay it back.
      const training = await trainCombatIfNeeded(ns, BL.joinStats, { allowDebt: true });
      if (training) {
        return { ...training, detail: `${training.detail} (for the Bladeburner division)`, target, infra };
      }
      // Not while Stanek's Gift is still to be asked for (lib/daemon-core.js sets
      // this): with SF7.3, joining grants an augmentation and forfeits the gift.
      if (globalThis.gordGiftPending) {
        return { action: "Bladeburner", detail: "waiting for Stanek's Gift before joining the division", target, infra };
      }
      if (ns.bladeburner.joinBladeburnerDivision()) {
        ns.tprint("Joined the Bladeburner division.");
        emitEvent("[join] Joined the Bladeburner division", "faction");
        this.releaseSlot();
        return { action: "Bladeburner", detail: "joined the division", bladePhase: "join", target, infra };
      }
      // Stats are met but the join failed (no BN6/7 or SF6/7 access?) - fall back.
      return this.ordinaryFlow(ns, { target, repTarget, opportunities, infra }, "Bladeburner join failed");
    }

    // Other factions' rep is stamped for any sleeve not on Bladeburner work.
    if (repTarget) {
      recordFactionWork(repTarget.faction, this.HACKING_FACTIONS.has(repTarget.faction) ? "hacking" : "field");
    }

    // 2. Simulacrum: Bladeburner and ordinary work run side by side.
    // 3. The action loop isn't up (waiting for a host): keep the slot productive.
    // Either way the slot is ordinary work's - and right after an install that
    // has to be combat first. An install puts every stat back to 1 but keeps the
    // division, so the join gate's training never runs again, and at 1 every
    // contract fails and max stamina is ~1: the slot studied hacking instead
    // (BN13, a whole run). The gym while it is affordable, else crime - never a
    // debt here, unlike the first trip to the gate.
    const simulacrum = this.hasSimulacrum(ns);
    const blade = this.bladeState();
    // The trophy finale: the slot studies for intelligence while the action loop
    // runs beside it on the Simulacrum (without it, the slot stays Bladeburner's).
    if (this._trophyFrozen && simulacrum) {
      const study = this.trophyStudy(ns);
      if (study) return { ...study, target, infra };
    }
    if (simulacrum || !blade) {
      const note = simulacrum ? "Bladeburner running alongside (Simulacrum)" : `${this.cfg.paths.bladeburner} not running`;
      if (!simulacrum) this.claimSlot();
      const retrain = await trainCombatIfNeeded(ns, BL.joinStats);
      if (retrain) {
        return { ...retrain, detail: `${retrain.detail} (combat after the install) | ${note}`, target, infra };
      }
      return this.ordinaryFlow(ns, { target, repTarget, opportunities, infra }, note);
    }

    // 4. Bladeburner's slot - lent to faction work while it rests. Not while the
    //    rest is for HP: nothing but the Regeneration Chamber (or dying) restores
    //    HP, so lending the slot then would hold the rest - and the loan - forever.
    const healing = (blade.hpFrac ?? 1) < BL.hpRestBelow;
    if (blade.resting && !healing && repTarget && BL.factionWorkWhileResting) {
      this.claimSlot();
      const type = startBestFactionWork(ns, repTarget.faction);
      if (type) {
        const stamina = blade.maxStamina > 0 ? Math.round((blade.stamina / blade.maxStamina) * 100) : 0;
        return {
          action: "Faction Work (blade resting)",
          detail: `${repTarget.faction} (${type}) -> ${repTarget.aug} while stamina recovers (${stamina}%)`,
          bladePhase: "ops",
          target: repTarget,
          infra,
        };
      }
      this.releaseSlot();
    }

    return { ...this.bladeSummary(ns, blade), target, infra };
  }

  /**
   * The Bladeburner branch's gordState: what the action loop is doing and why.
   * `bladePhase` is the journal's identity for it - one line per change of
   * phase (contracts, a black op, a general fallback), not per contract switch.
   * @param {NS} ns @param {any} blade
   */
  bladeSummary(ns, blade) {
    const w = blade.want ?? {};
    const rank = ns.format.number(blade.rank ?? 0);
    const next = blade.nextBlackOp
      ? ` | next ${blade.nextBlackOp.name} @ ${ns.format.number(blade.nextBlackOp.rank)}`
      : blade.allBlackOpsDone ? " | all black ops done" : "";
    // Rest phases (Field Analysis / Recruitment / ...) come and go every few
    // minutes, so they belong to the "ops" phase rather than getting their own.
    const phase = w.type === "Black Operations" ? `blackop-${w.name}`
      : w.type === "General" && !blade.resting ? `general-${w.name}`
      : "ops";
    return {
      action: "Bladeburner",
      detail: `${w.name ?? "idle"} (${w.reason ?? ""}) | rank ${rank}${next}`,
      bladePhase: phase,
    };
  }

  /**
   * After the decision: the final slot answer for the action loop, and - once
   * every black op is done and the node may finish - the finisher in blade mode.
   * @param {NS} ns @param {any} _state
   */
  afterDecide(ns, _state) {
    this.publishControl(!this._slotClaimed);
    if (this._trophy?.phase === "hold") this.launchTrophyHold(ns);

    // The FRESH state only: globalThis survives into the next BitNode, and the
    // last node's "all black ops done" must not launch the finisher on tick one
    // of this one.
    const blade = this.bladeState();
    if (this._finishAllowed && blade?.allBlackOpsDone) {
      ensureHelper(ns, this.cfg.paths.finishBn, { args: [this.plannedNextBN(ns), this.cfg.paths.driver, "blade"] });
    }
  }

  /** Rank, stamina and skill points, plus the sleeve and gang rosters. @param {NS} ns */
  statusLine(ns) {
    const b = this.bladeState();
    const u = globalThis.gordBladeUpkeep;
    const bladeNote = b
      ? ` | Blade: rank ${ns.format.number(b.rank)}, stamina ${Math.round((b.stamina / Math.max(1, b.maxStamina)) * 100)}%` +
        `${u?.skillPoints != null ? `, ${u.skillPoints} SP` : ""}, ${b.action?.name ?? "idle"}` +
        `${this._installHeld ? ", installs held (finish)" : ""}${this._bankNote}`
      : ns.bladeburner.inBladeburner() ? " | Blade: action loop not running" : " | Blade: not joined";
    const s = globalThis.gordSleeveState;
    const sleeveNote = s?.mode === "blade" || s?.bladeActive
      ? ` | Sleeves: ${s.bladeContracts ?? 0} on contracts, ${s.bladeInfiltrating ?? 0} infiltrating` +
        `${s.bladeSupporting ? `, ${s.bladeSupporting} supporting` : ""}`
      : "";
    const gang = globalThis.gordGangState;
    const gangNote = gang ? ` | Gang: ${gang.members}/${gang.maxMembers} (${gang.faction})` : "";
    const t = this._trophy;
    const trophyNote = t ? ` | Trophy: ${t.phase}${t.waiting.length ? ` (${t.waiting.join(", ")})` : ""}` : "";
    return bladeNote + sleeveNote + gangNote + trophyNote;
  }
}
