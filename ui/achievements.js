// ui/achievements.js
//
// The ACHIEVE dashboard cards: where the campaign goes next, and the STEAM
// achievements still missing (98 of the game's 109 are on Steam), in the order the
// route takes them (STEAM_ROUTE), with where and how. Reads globalThis.gordAchievements (lib/achievements.js, from
// the save - Netscript has no achievement API) and globalThis.gordCampaign (the
// daemon's plan, lib/daemon-lib.js plannedNextNode).
//
// Returns [] until the save has been read, so the tab shows its placeholder.

import { card, label, statRow, el } from "./dashboard-lib.js";
import { CONFIG, CHALLENGE, forNode, isChallengeRun } from "../lib/config.js";
import { steamProgress } from "../lib/achievements-logic.js";
import { levelMap, ownedLevelOf, runOverrides, sourceFileLevel } from "../lib/capabilities.js";

// Steps of the plan shown ahead of the current one; the rest is a count.
const STEPS_SHOWN = 8;

/**
 * @param {NS} ns
 * @param {typeof import("./dashboard-lib.js").COLORS} C
 * @returns {any[]}
 */
export function extraCards(ns, C) {
  const published = globalThis.gordAchievements;
  if (!published) return [];
  const reset = ns.getResetInfo();
  const cards = [planCard(C, reset, published)];
  if (!Array.isArray(published.ids)) {
    cards.push(card(C, "ACHIEVEMENTS", [label(C, `Could not read the save: ${published.error || "unknown error"}`)]));
    return cards;
  }
  // The Steam set only (98 of the game's 109 - lib/achievements-logic.js).
  const steam = steamProgress(published.ids);
  const left = steam.todo.length;
  cards.push(card(C, "STEAM ACHIEVEMENTS", [
    statRow(C, ">", `${steam.held} of ${steam.total} held`, left ? `${left} to go` : "all of them", left ? C.yellow : C.green),
    statRow(C, ">", "In the game", `${published.ids.length} held (11 have no Steam twin)`, C.dim),
  ]));
  if (left) cards.push(routeCard(C, steam.todo, trophyLive(reset)));
  return cards;
}

/** The trophy run's live phase, when this node is one and its daemon is publishing. */
function trophyLive(reset) {
  const t = globalThis.gordTrophyState;
  return t && t.node === reset?.lastNodeReset && Date.now() - (t.updatedAt ?? 0) < 5 * 60_000 ? t : null;
}

/**
 * The missing Steam achievements in the order they come, numbered, each with
 * where it is earned and how. In the trophy run the live phase is marked.
 * @param {any} C @param {ReturnType<typeof steamProgress>["todo"]} todo @param {any} trophy
 */
function routeCard(C, todo, trophy) {
  const rows = [];
  if (trophy) {
    rows.push(statRow(C, "*", "Trophy run", `${trophy.phase}${trophy.waiting?.length ? ` - ${trophy.waiting.join(", ")}` : ""}`, C.green));
  }
  todo.forEach((a, i) => {
    const live = !!trophy && !!a.phase && a.phase === trophy.phase;
    rows.push(el("div", { style: { marginBottom: "6px" } },
      el("div", { style: { fontSize: "12px", color: live ? C.green : C.blue } },
        `${i + 1}. ${a.name}`,
        el("span", { style: { color: C.dim } }, `  - ${a.stage}${a.phase ? ` (${a.phase})` : ""}`)),
      el("div", { style: { fontSize: "11px", color: C.dim } }, a.how),
    ));
  });
  return card(C, "ROUTE", rows);
}

/**
 * The steps of campaign.order that are still open, in order, with the one the
 * daemon will enter next marked. Levels are the owned ones where the save has
 * been read for this node (a BN12 run reports its SF12 override as the level).
 * @param {any} reset @param {Set<string>} held
 * @param {Map<number, number> | null} [saved] - owned Source-File levels from the save
 */
export function openSteps(reset, held, saved = null) {
  const current = Number(reset?.currentNode ?? 0);
  return CONFIG.campaign.order.map(([node, target]) => {
    if (target === "challenge") {
      const id = CHALLENGE[node]?.achievement;
      const inHand = node === current && isChallengeRun(reset);
      return { node, text: `BN${node} challenge`, done: !!id && held.has(id), inHand };
    }
    const level = ownedLevelOf(reset, node, saved, held) ?? sourceFileLevel(reset, node);
    return { node, text: `BN${node} to ${node}.${target}`, done: level >= target, inHand: node === current && level + 1 >= target && level < target };
  }).filter(step => !step.done);
}

function planCard(C, reset, published) {
  const plan = globalThis.gordCampaign;
  const held = new Set(Array.isArray(published.ids) ? published.ids : []);
  const fresh = published.ownedSF != null && published.updatedAt >= Number(reset?.lastNodeReset ?? 0);
  const steps = openSteps(reset, held, fresh ? levelMap(published.ownedSF) : null);
  const rows = [];

  const sf12 = runOverrides(reset).get(12);
  const here = `BN${reset.currentNode} ${forNode(reset.currentNode).name ?? ""}${isChallengeRun(reset) ? " - CHALLENGE RUN" : ""}` +
    (Number(reset.currentNode) === 12 && sf12 !== undefined ? ` - SF12 at level ${sf12} for the run` : "");
  rows.push(statRow(C, ">", "This run", here, isChallengeRun(reset) ? C.yellow : C.blue));
  if (plan) {
    const next = plan.override != null
      ? (plan.override > 0 ? `BN${plan.override} (your choice)` : "halt (your choice)")
      : plan.waiting ? "waiting for the save to be read"
      : plan.node > 0 ? `BN${plan.node}${plan.challenge ? " as its challenge run" : ""}`
      : CONFIG.moneyRunNode > 0 && Number(reset.currentNode) !== CONFIG.moneyRunNode
        ? `plan complete - enter BN${CONFIG.moneyRunNode} for the trophy run`
        : "plan complete - you choose";
    rows.push(statRow(C, ">", "After this node", next, plan.waiting ? C.yellow : C.green));
  }
  for (const step of steps.slice(0, STEPS_SHOWN)) {
    rows.push(statRow(C, step.inHand ? "*" : "-", step.text, step.inHand ? "this run earns it" : "", step.inHand ? C.green : C.dim));
  }
  if (steps.length > STEPS_SHOWN) rows.push(label(C, `...and ${steps.length - STEPS_SHOWN} more steps (campaign.order in lib/config.js).`));
  if (steps.length === 0) {
    rows.push(label(C, CONFIG.moneyRunNode > 0
      ? `Every step of campaign.order is done - the rest is the trophy run in BN${CONFIG.moneyRunNode} (see ROUTE).`
      : "Every step of campaign.order is done."));
  }
  return card(C, "CAMPAIGN", rows);
}
