# Achievements, exploits and the BitNode order

What is still missing, what each one takes, and what the bot does about it. Written
2026-10-04 from the save of 2026-10-03 (in BN7 going for 7.2), brought up to date
2026-10-23, against the game source at v3.0.2 (`src/Achievements/Achievements.ts`,
`src/Exploits/*`, `src/BitNode/BitNode.tsx`).

New to the game? Read [GUIDE.md](GUIDE.md) first.

## Where things stand

> **2026-12-21: 97 of the 98 Steam achievements held.** The trophy run in BN1 brought NeuroFlux
> 255, Power Overwhelming, the skill-point bank and Smart! within a day and a half. Left:
> **Massive debt**, which needs a node of its own: `run /tools/debt.js --enter` (~13h) - see
> One-offs for why an ordinary node never gets there.

> **2026-12-19: 92 of the 98 Steam achievements held** (94 in game). SF12 is at 50, so the
> BN12 challenge is done and every node starts on NeuroFlux 50; BN1, 3, 7 and 9 challenges
> are done too (BN9 ended on hacking at 125h, so its skill-point bank never happened). Left,
> in order: the **BN10 challenge** (in hand - you backdoor w0r1d_d43m0n at the end), then the
> **trophy run** in BN1 for NeuroFlux 255, Power Overwhelming, the 100,000 skill-point bank,
> Smart! and Massive debt - see section 4. The HUD's ACHIEVE tab now shows only the Steam
> set: the count out of 98 and the ones left in this order (STEAM_ROUTE in
> `lib/achievements-logic.js`).

> **2026-11-25: the goal is now the 98 Steam achievements, not all 108 in the game.** The
> game marks ten achievements `NotInSteam` (`src/Achievements/Achievements.ts`, v3.0.1):
> SF13.1, SF14.1, SF15.1, "More BitNodes, please!", the BN14 and BN15 challenges, both
> IPvGO ones and both dark net ones. On the live save of that day 87 of the 98 were held.
> The eleven left: the challenges of BN1, 3, 7, 9, 10 and 12, NeuroFlux 255, Hacking
> 100,000, Intelligence 255, 100,000 unspent Bladeburner skill points and Massive debt.
> `campaign.order` follows that goal; the rest of this page still describes all of them.
>
> **2026-12-04, game v3.0.2:** 89 of the 98 held (BN1 and BN3 challenges done). v3.0.2 has 109
> achievements, 98 on Steam - The Void, its one addition, is `NotInSteam`. Checked against the
> installed build's own source: no achievement condition changed, and nothing the repo calls
> was removed from the API. BN9's challenge run now finishes through the Bladeburner black
> ops (`bn9/challenge.js`) and banks the 100,000 unspent skill points on the way: the hacking
> finish stood at 1,459 of 6,000 after 112 hours.

As of the save of 2026-10-23, in **BN14.1** (about 60 hours in):

- **72 of 109** achievements held. The 37 missing are all listed below, and the plan
  table covers every one of the game's 109 (checked against `AchievementData.json`).
- **11 of 11** exploits (Source-File -1): all held, and UNACHIEVABLE with them.
- Source-Files: 1.3, 2.1, 3.3, 4.3, 5.3, 6.1, 7.3, 9.3, 10.3, 13.1. Never finished: BN8,
  11, 12, 14 (in progress), 15.

The game here is **v3.0.2** since 2026-12-04 (it was v3.0.1 when this page was written). v3.0.2
adds **The Void** (`run tools/void.js`; not a Steam achievement) - see the note below.

Cheapest still open, in this order: **Ten Steps Ahead** (the Go helper's streak focus, on in BN14 - hours), **Massive debt**
(`tools/debt.js`, 13 idle hours at a node's end).

To see the current list at any time:

| Where | What |
| --- | --- |
| HUD, **ACHIEVE** tab | The campaign's next steps, the Steam count (of 98) and the Steam achievements still missing, in route order. The daemon reads them out of the save with [`lib/achievements.js`](../lib/achievements.js) (Netscript has no achievement API; `singularity.getSaveData` does have the save). |
| `node offline/achievements.mjs` | The same list from the newest save file, without the game. |

The 37 fall into five groups (the exploits are done). In the order worth doing them:

| Group | Count | How they are earned |
| --- | --- | --- |
| First Source-Files, all at level 3 | 6 | The campaign (`campaign.order`). |
| Challenges | 12 | Campaign steps of `[n, "challenge"]`. |
| The money run | 10 | One long run with a mature corporation, held open. |
| Grinds | 6 | Time - and for two of them, dark net automation that does not exist yet. |
| One-offs | 3 | A trick each. |

---

## 1. Exploits (Source-File -1)

*All eleven held since 2026-10-18; kept here as the record of how.*

The developers left eleven easter eggs for players who poke at the game itself. Each is a
level of SF-1 (0.1% on most multipliers per level, so a trophy rather than a strategy) and
a hidden achievement. From the source: *"finding ways to break a hacking game is very much
a learning experience in the spirit of the game."*

```
run tools/exploits.js
```

It costs exactly 1.6GB (it has to: `ns.bypass` only pays out to a script at the base cost),
stays up for about 16 minutes, and puts back everything it touches when it exits or is
killed.

| Exploit | How | Who does it |
| --- | --- | --- |
| UndocumentedFunctionCall | `ns.exploit()` | the script |
| Bypass | `ns.bypass(document)` from a 1.6GB script, reaching `document` without naming it | the script |
| INeedARainbow | `ns.rainbow(guess)` with the right word | the script (it reports which guess matched) |
| TimeCompression | The game's 15-second heartbeat pays out if two beats land under 500ms apart. The script hands the next beat a zero delay, once. | the script |
| PrototypeTampering | Every 15 minutes the game checks `(55).toExponential()`. The script answers wrongly for the number 55 only, and restores the original the moment it has been asked. | the script, within 15 minutes |
| Unclickable | A hidden `<div>` that pays out only for a real click made while it is still computed as hidden. The script shows it and hides it again in the capture phase of your click. | **you click the green box** |
| N00dles | City > New Tokyo > Noodle Bar > "Eat noodles". | **you walk there**; the script presses the button if it is running |
| RealityAlteration | `ns.alterReality()` holds a local variable that is always false and pays out if it is true. Only a debugger can change another function's local. | **you**, with DevTools: see below |
| TrueRecursion | "Beat BN1 in megabyteburner 2000": the Arcade in New Tokyo runs an old Bitburner in a frame, and pays out when that inner game reports a destroyed BitNode. | **you**: see below |
| EditSaveFile | Edit your save. | **you**: `node offline/edit-save.mjs` |
| YoureNotMeantToAccessThis | Open the dev menu. | held |

**RealityAlteration.** Open DevTools (Steam build: the *Debug* menu > *Activate*; browser:
F12), then `run tools/exploits.js --reality`. Ten seconds later the script calls
`ns.alterReality()`, and the `console.warn` inside it hits a `debugger` statement. In the
Call Stack pane choose the frame *below* the top one (the game's `alterReality`), find the
single `false` boolean under Scope, double-click it, type `true`, and resume.

**TrueRecursion** (done this way 2026-10-18). The Arcade (`src/Arcade/ui/BBCabinet.tsx`)
grants it for a `message` event whose data is `true` and whose origin is
`https://bitburner-official.github.io` - the inner game's page. The inner game is Bitburner
v0.30.0: only `.script` files, in a sandboxed interpreter that cannot reach the page, so a
script in there cannot send it. The DevTools console can:

1. New Tokyo > Arcade, inner game showing (the tutorial does not matter).
2. DevTools (Steam: *Debug* > *Activate*) > Console. In the context dropdown at its top
   left, switch `top` to the inner game's frame (`bitburner-legacy` /
   `bitburner-official.github.io`). From `top` the origin is the main game's and nothing
   happens.
3. `parent.postMessage(true, "*")`, Enter. (If pasting is blocked, type `allow pasting` first.)

The honest way still works too: finish BN1 in the inner game.

**EditSaveFile.** The source says it in so many words: *"Yes, you're supposed to gain the
EditSaveFile exploit by editing your real save file."* Save in the game, then outside it:

```bash
node offline/edit-save.mjs
```

It adds the one entry to a **copy** of the newest save (`bitburnerSave_edited_...`), reads the
copy back to check it, and prints the path. Import it with Options > Import game. The
original file is never written to.

**UNACHIEVABLE.** Its condition is the literal `false`, under the comment *"Hey Players! Yes,
you're supposed to modify this to get the achievement!"* (`src/Achievements/Achievements.ts`).
The game's dev menu has an Achievements panel that grants it, but the sidebar only offers
that menu in development builds (`NODE_ENV === "development"`), never the Steam release -
`ns.openDevMenu()` there is the ASCII-art joke that pays out YoureNotMeantToAccessThis, not
the menu. So edit the save, the same way as EditSaveFile: export, then

```bash
node offline/edit-save.mjs <the exported file> --achievement UNACHIEVABLE
```

and import the copy it writes. The game never re-checks an achievement it finds in the
save, and syncs the list to Steam when Options has Steam achievement sync on.

---

## 2. The BitNode order

`campaign.order` in [`lib/config.js`](../lib/config.js) is the plan every daemon follows
when it finishes a node. Reordered 2026-10-25 for the shortest total time, from BN8.1 on:

| # | Steps | Why here |
| --- | --- | --- |
| 1 | `[8, "challenge"]` | SF8.2: the trader shorts from then on, in every node. BN8 straight after BN8.1. |
| 2 | `[11, 3]` | Each queued aug multiplies the next one's price by 1.9 x [1, .96, .94, .93] at SF11 0-3 (`AugmentationHelpers.ts`): 11.3 makes the tenth aug of a batch ~25% cheaper than 11.1 does, in every run after. |
| 3 | `[12, 10]` | Nine BN12 runs (reviewed 2026-10-31: a level costs a run and saves about 5h, so it never pays for itself; ten is a first helping, the rest come back in step 6). Runs are **each entered at Source-File 12 level 0** (below), so each costs what BN12.1 costs. Every level is a NeuroFlux level at the start of every later node: +1% on nearly every multiplier, x1.63 at 49. |
| 4 | `[13, "challenge"], [13, 3]`, `[2, ...]`, `[6, ...]` | Second (challenge) and third runs. SF13.2/13.3 grow Stanek's Gift (30 -> 36 -> 42 cells); SF2/SF6 add a few percent. |
| 5 | `[8, 3]` | Done 2026-11-16. **From 2026-11-25 the goal is the 98 Steam achievements** (see the top of this page), so `[15, 3]`, `[14, "challenge"]` and `[14, 3]` are out of the order: none of what they earn is on Steam. Put them back after step 6 for the in-game set. |
| 6 | `[1, "challenge"], [3, ...], [9, ...], [7, ...]`, then `[12, 50]`, then `[10, "challenge"]` | Challenge-only runs of nodes already at level 3, easiest first: they award no Source-File. Then BN12 the rest of the way to 50 (27 on 2026-11-25; it ran straight after 8.3 from 11-14 to 11-25). The owner chose challenges before BN12 on 2026-11-25; BN12 first was estimated 25-50h quicker overall, because BN9 and BN7 need hacking 6000 at x0.5 and x0.35 and each BN12 level is +1% on the multipliers that get there. BN10 ends by hand - the natural slot for `tools/debt.js`. |

**Why BN12 is entered at level 0.** BN12's multipliers are built from the Source-File 12
level *in effect* plus one (`BitNode.tsx` `initBitNodeMultipliers`; BN12 is the only node
whose multipliers read it), while destroying it raises the level *owned* (`RedPill.tsx`).
A BitNode option (`sourceFileOverrides`) sets the level in effect for one run, so every BN12
run is entered with SF12 at `campaign.recursionLevel` (0): x1.02 penalties instead of
x1.02^level (x2.69 at level 50: server money x0.14, hacking level x0.37, world daemon x2.69).
It costs the free NeuroFlux levels inside BN12 only. `lib/finish-bn-logic.js` adds the
option whenever the next node is 12. Such a run is never a challenge run (BN12 has none).

Because `getResetInfo().ownedSF` holds the levels *in effect*, a BN12 run reports SF12 at 0.
The plan therefore reads the owned levels out of the save (`lib/achievements.js`, the same
read as the achievements, redone at every node start) and **waits** while it has none for
this node - it never guesses, since a guess of 0 would loop on BN12 for good. CHALLENGE_BN12
held also proves level 50. The HUD's SF tab shows owned levels and marks the one in effect.

The steps already done stay at the top of the list (7.2, 9.3, 5.3, 7.3 and the first runs
of 13, 14, 11 and 8), so an older save still plans right. The first runs went in this order,
biggest permanent gain first:

| Step | What the Source-File gives | The run |
| --- | --- | --- |
| BN13.1 | Stanek's Gift in every node: free multipliers, charged with spare RAM | Bladeburner finish (hacking level x0.25, world daemon x3); rank x0.45, Stanek power x2 |
| BN14.1 | IPvGO bonuses doubled, everywhere | Bladeburner finish (hacking level x0.4, world daemon x5); rank x0.6, skill costs x2 |
| BN11.1 | Each augmentation bought raises the others' price 4% less (6%, 7% at levels 2, 3); company favor pays salary | Gang daemon; augs x2, server money x0.01, crime money x3 |
| BN8.1 | WSE and TIX API free from minute one in every node (8.2: shorts; 8.3: limit orders) | Stock trader only: every other income is zero |
| BN12 | Start every node with NeuroFlux Governor at the Source-File's level | Gang daemon; entered at SF12 0, so x1.02 at every level |

A challenge run awards a Source-File level like any other, so each node's challenge run is
its second run and the third is plain: no node needs a fourth entry.

**BN15.** The bot has no hacking finish in BN15 (The Red Pill comes
only from the dark net's labs there). The Bladeburner black ops end it without one -
`destroyW0r1dD43m0n` accepts them in place of the hacking requirement - and
`bn15/daemon.js` runs the Bladeburner engine (`BITNODE[15].bladeburner.enabled`, on
since 2026-10-23). Slow (rank x0.2, skills x3), but it earns SF15 and the BN15 challenge
with no dark net code. Switched off, the plan halts in BN15 for the player.

Three things the order cannot do for you:

- **BN10 is finished by hand.** The bot never backdoors `w0r1d_d43m0n` there
  (`backdoor.skipFinalHost`). When the plan reaches `[10, "challenge"]` it enters BN10 with
  the right options and then waits for you, and you pick the next node on the BitVerse
  screen yourself.
- **None of the new daemons (BN8, BN11-15) and no challenge run has been through a live
  game.** The plan enters them anyway; watch the first run of each. An explicit argument
  (`run /bn7/daemon.js 9`) overrides the plan for the rest of a node, and the HUD's FINISH
  switch holds any finish.
- **Speed demon** (a node inside 48 hours) is not planned for; a BN12 run at SF12 level 0
  with today's Source-Files should do it without help.

---

## 3. Challenge runs

Each is "finish BN-n without its mechanic". A step of `[n, "challenge"]` in `campaign.order`
makes the bot enter node n with the BitNode options that make the restriction a rule of the
game (so neither a script nor a misclick can break it), and play that run with a config
that stops reaching for what is gone (`CHALLENGE` in `lib/config.js`). The run still awards
a Source-File level, which is why each sits before the node's level step.

| Node | Entered with | What the bot does differently | Notes |
| --- | --- | --- | --- |
| BN1 | `restrictHomePCUpgrade` | Nothing: home stops at 128GB / 1 core by the game's hand; purchased servers are not capped. | Daemon and on-home helpers must fit 128GB. |
| BN2 | `disableGang` | Plain daemon (`bn1/daemon.js`); no gang bootstrap. | World daemon x5 (hacking 15,000 at x0.8). The long one. |
| BN3 | `disableCorporation` | Plain daemon; corp scripts off. | Augs x3 in money and rep. A gang (SF2) carries it. |
| BN6, BN7 | `disableBladeburner` | Plain daemon; finish by hacking. | Hacking level x0.35, world daemon x2: 6,000 real levels. The corporation (valuation x0.2) and gang pay for it. |
| BN8 | `disable4SData` | The trader never buys 4S and trades on its own forecast estimate throughout. | It already starts that way. |
| BN9 | `disableHacknetServer` | Plain daemon; no hacknet servers, no hacknet nodes. | The condition is zero hacknet income *and* spending. |
| BN10 | `disableSleeveExpAndAugmentation` | Nothing: sleeves still work, they just never gain. | Finished by hand. |
| BN13 | (marker only) | Stanek's Gift is never accepted. | |
| BN14 | (marker only) | The IPvGO helper is not started, and exits if started by hand (it reads the run's config with `forReset`). Do not play the board through the API yourself either: one API move or cheat voids it for the whole node. | A second run, so SF14.1 does not depend on it. |
| BN15 | - | Nothing here ever calls `dnet.heartbleed`; any BN15 finish earns it, the black-ops one included. | |
| BN12 | SF12 overridden to 0 (every BN12 run) | `[12, 10]` early, `[12, 50]` after the challenge runs of 1, 3, 9 and 7: fifty runs, each at BN12.1's difficulty. | The first ten help every later node; the rest are owed for the achievement (27 done by 2026-11-25). |

*The marker.* BN13 and BN14 have no option to set - their challenge is something the player
must not do - so every challenge entry also carries a Source-File override that overrides
nothing (a level-3 file set to 3). It is what lets every script see, from
`getResetInfo()` alone, that this run is the challenge run.

*Caveats.* The plain daemon has only ever run in BN4. In a challenge run it is working
against a node's multipliers without the mechanic that node's own daemon leans on, so these
are the slowest runs on the plan; if one stalls, `run /bn1/daemon.js <next node>` (or the
BitVerse screen) moves on and the step stays open for later.

---

## 4. The money run, now the trophy run

> **2026-12-19:** every money-run achievement but NeuroFlux 255 and Power Overwhelming is
> held, so the money run became the **trophy run**: one ordinary BN1 entry after the BN10
> challenge, for the five Steam achievements no node is tied to. `moneyRunNode: 1` arms
> it; an ordinary BN1 entry then plays `bn1/trophy.js` with the `MONEY_RUN` overlay (a BN1
> challenge run does not). Untested in a live game - watch the first one.

**Why BN1.** Every multiplier is 1 (hacking level, corporation valuation, hacknet
production, Bladeburner rank), and its challenge is already done.

**The phases** ([`lib/trophy-logic.js`](../lib/trophy-logic.js), run by the Bladeburner
engine, [`lib/blade-daemon.js`](../lib/blade-daemon.js)):

| Phase | What happens | Earns |
| --- | --- | --- |
| build | An ordinary run with the corporation as the engine (its $150b seed held for early, the growth loop on) and the ordinary install policy. Bladeburner runs beside the aug flow on The Blade's Simulacrum (SF7.3). Once no real aug is left, NeuroFlux's reputation is bribed with corp funds (`augs.install.neuroFluxBribe`: 40 levels ahead, and for the whole way to 255) and the levels install in batches. | Neuroflux is love... |
| finale | NeuroFlux 255 installed: no more installs or aug buying. The hacknet fleet is bought out, every hash goes to Improve Studying (no cap), you study at ZB, and Operation Daedalus stays held, so Bladeburner skill points bank (`bladeburner.skillPointBank`). | Power Overwhelming (every hacking aug + NeuroFlux 255 is ~x370: ~2.4m hacking exp), You should really spend those... |
| hold | Once hacking 100,000 and the bank are in (each waited for at most `trophy.hackingWaitMs` / `bankWaitMs`), the daemon hands over to `tools/study-hold.js --go --stop-helpers --then-driver`: helpers stopped, you and every sleeve in class at ZB until intelligence 255, then the bot restarts itself. | Smart! |

Estimates (mine, unmeasured): build ~8-12h (BN12's corp solved money in 6-8h), finale a few
hours unless the bank needs longer (up to 24h before the hold goes ahead without it; the
bank keeps filling after), hold ~19h (intelligence alone is 4-8h with a full fleet; the
debt from $0 is the long pole).

**By hand**, any time: `run tools/study-hold.js` reports and estimates without changing
anything.

---

## 5. Grinds

| Achievement | Needs | Plan |
| --- | --- | --- |
| Wolf of Wall Street | $1e15 stock profit inside one node. | BN8 is where the trader runs longest and with the whole bankroll; three BN8 runs are on the plan. If none gets there, hold one open. |
| Smart! | Intelligence 255 (148 today - about 28 times the experience). | Comes with everything else on this page: finishing nodes, grafting, black ops. Not worth a detour. |
| You should really spend those... | 100,000 Bladeburner skill points unspent. | Collected in **BN9's challenge run** (rank x0.9, the mildest Bladeburner node left on the campaign): `CHALLENGE[9]` sets `bladeburner.skillPointBank: 100_000`, and with a bank set a finishing run holds Operation Daedalus until 100,000 points stand unspent - about 300,000 rank past the point it is ready - then lets the node end (`lib/blade-daemon.js` `bankPending`; it gives up after `skillPointBankMaxMs`, 36 hours). The points only bank once Daedalus is ready and held. In any other Bladeburner node, put the same key in its BITNODE entry. |
| Ten Steps Ahead | Ten IPvGO wins in a row against Illuminati (no faction needed). | The Go helper's **streak focus** (`go.streak`, on in BN14): every game goes to Illuminati until the streak lands - the achievement list or the game's own highest-streak record says when - then the rotation resumes. Streaks are kept per opponent, so nothing else breaks one but a loss, a board abandoned mid-game, or an aug install. Daedalus plays Illuminati's move 90% of the time and the helper beat it 114-14 in BN14, so expect hours. |
| Make your Own Network | 50 backdoored dark net servers at once (stasis-linked ones do not count). | Any node: DarkscapeNavigator.exe ($50m on the dark web, $30m at Chongqing's Shadowed Walkway) opens the dark net. Not automated. |
| Into the Depths | The Sword installed: the sixth dark net lab's prize (seventh in BN15). | The labs need BN15 or SF15, and each lab's prize is chosen by what is *installed* - six lab clears with an install after each, in one node. Not automated. |

## 6. One-offs

| Achievement | How |
| --- | --- |
| Massive debt ($1b in debt) | Classes are the only thing that charges without checking your balance: you and eight sleeves in Powerhouse Gym burn $21,600/s, ~13 hours. Nothing may earn meanwhile, and in an ordinary node something always does: SF9.3 starts each one with a free hacknet server, and once the hash store is full the game sells the overflow for cash by itself. So `run /tools/debt.js --enter` jumps (b1t_flum3, ending the node you are in) to a BN1 with hacknet servers, gang, corporation and Bladeburner disabled, and starts itself there. `early/driver.js` recognises that run and leaves the bot off. |
| IPvGO anticheat | Get ejected for cheating: a failed cheat, after any earlier cheat attempt in the same game, has a 10% chance. The cheat API needs SF14.2, or BN14 with SF14.1 already held (`checkCheatApiAccess`) - so not in a first BN14 run, and never in the BN14 challenge run (a cheat voids it). The `[14, 3]` run, or any node after it. Not automated. |
| The Void | In the game since v3.0.2; not a Steam achievement. `run tools/void.js`. The Void is a location with no city that grants it when its page opens; `singularity.goToLocation("The Void")` opens it from anywhere. By hand: Ishima > "0x6C1" (the glitch), wait about 25 seconds. |
| UNACHIEVABLE | Edit the save - see the note in section 1. |

---

## Not automated

Things on this page the code does not do yet, in the order I would build them:

1. **A dark net player** (`ns.dnet`): a crawler that runs itself on dark net servers, 24
   password puzzles, and the labs. Two achievements need it, and it is the fast way through
   BN15 (The Red Pill is the fourth lab's prize there). Large - 1,500 lines or more. Until
   then BN15 goes through the black ops (`BITNODE[15].bladeburner.enabled`).
2. **Stronger investment rounds.** Rounds 3-4 still use fixed targets and fall well short of
   the corporation manual's offer benchmarks in the model; `corp.growth.fromRound: 3` is the
   untested opt-in.
3. A deliberate **cheat-until-ejected** tool for IPvGO anticheat (about 80 lines: a
   board, then cheats until a failure ejects you), usable once SF14.2 is held. The
   Illuminati streak mode exists (`go.streak`).
