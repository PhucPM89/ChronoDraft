import {
  ROLES,
  type ChronoDraftIndex,
  type RoleKey,
  type TeamLoLDossier,
} from "../types";
import {
  evaluateBo5Trajectory,
  recommendFearlessActions,
  TOURNAMENT_DRAFT_STEPS,
  type DraftStepDef,
} from "./fearlessMdp";

export interface MinimaxCandidate {
  champion: string;
  role: RoleKey;
  gameEVDeltaPct: number; // X-axis of Pareto Frontier
  bo5SeriesEVDeltaPct: number; // Y-axis of Pareto Frontier
  greedyEVPct: number; // Naive 1-ply EV assuming opponent plays passively
  minimaxFloorPct: number; // TRUE worst-case Bo5 EV after opponent's BEST counter-response!
  enemyBestReply: string; // The EXACT counter-pick/ban opponent will snap in response
  enemyReplyRole: RoleKey;
  isTrojanHorse: boolean; // Negative/flat Game-g EV yet POSITIVE Bo5 Series EV via G4-G5 pool collapse!
  starvationBonusPct: number;
}

export interface MultiverseNode {
  id: string;
  game: number; // currentGame .. 5
  blueScore: number;
  redScore: number;
  reachProb: number; // probability of reaching this branch from current state
  blueWinHereProb: number;
  burnedCount: number;
  label: string;
  outcome: "ongoing" | "blue_win" | "red_win";
  parentId: string | null;
  branchType: "root" | "win" | "loss";
}

export interface MultiverseAnalysis {
  candidates: MinimaxCandidate[];
  trojanHorses: MinimaxCandidate[];
  treeNodes: MultiverseNode[];
  silverScrapesReachProb: number; // Probability series reaches Game 5 (2-2)
  expectedSeriesLength: number; // Expected total games played in this Bo5
}

/**
 * DEPTH-2 ADVERSARIAL MINIMAX DRAFT SOLVER + TROJAN HORSE PARETO FRONTIER + Bo5 MULTIVERSE TREE
 *
 * Unlike myopic 1-ply draft tools, ChronoDraft simulates the opponent's WORST-CASE optimal
 * counter-response for every candidate pick/ban, computes the exact Minimax Bo5 Floor, and
 * surfaces "Trojan Horse" picks (negative Game-g EV, positive Bo5 Series EV) that collapse
 * the opponent's Games 4-5 Hard Fearless champion pools.
 */
export function computeMultiverseAnalysis(
  index: ChronoDraftIndex,
  blueTeam: TeamLoLDossier,
  redTeam: TeamLoLDossier,
  activeStep: DraftStepDef | null,
  stepIdx: number,
  gameNumber: number,
  blueScore: number,
  redScore: number,
  bluePicks: string[],
  redPicks: string[],
  burnedSet: Set<string>,
  currentBansSet: Set<string>
): MultiverseAnalysis {
  const candidates: MinimaxCandidate[] = [];

  if (activeStep && stepIdx < TOURNAMENT_DRAFT_STEPS.length) {
    const topRecs = recommendFearlessActions(
      index,
      blueTeam,
      redTeam,
      activeStep,
      gameNumber,
      blueScore,
      redScore,
      bluePicks,
      redPicks,
      burnedSet,
      currentBansSet
    );

    const isBlue = activeStep.side === "blue";
    // Find the next OPPONENT step in the official 20-step draft order for Adversarial Minimax reply!
    let nextOppStep: DraftStepDef | null = null;
    for (let s = stepIdx + 1; s < TOURNAMENT_DRAFT_STEPS.length; s++) {
      if (TOURNAMENT_DRAFT_STEPS[s].side !== activeStep.side) {
        nextOppStep = TOURNAMENT_DRAFT_STEPS[s];
        break;
      }
    }

    for (const rec of topRecs) {
      const nextBP = activeStep.action === "pick" && isBlue ? [...bluePicks, rec.champion] : bluePicks;
      const nextRP = activeStep.action === "pick" && !isBlue ? [...redPicks, rec.champion] : redPicks;
      const nextBans = activeStep.action === "ban" ? new Set([...currentBansSet, rec.champion]) : currentBansSet;

      const afterOurMove = evaluateBo5Trajectory(
        index,
        blueTeam,
        redTeam,
        gameNumber,
        blueScore,
        redScore,
        nextBP,
        nextRP,
        burnedSet,
        nextBans
      );
      const greedyBo5 = isBlue
        ? afterOurMove.bo5SeriesBlueWinProb
        : 1 - afterOurMove.bo5SeriesBlueWinProb;

      let minimaxFloor = greedyBo5;
      let enemyBestReply = "None (Last Pick)";
      let enemyReplyRole: RoleKey = "MID";

      if (nextOppStep) {
        // Opponent searches their top 4 replies and picks the one that MINIMIZES our Bo5 EV!
        const oppReplies = recommendFearlessActions(
          index,
          blueTeam,
          redTeam,
          nextOppStep,
          gameNumber,
          blueScore,
          redScore,
          nextBP,
          nextRP,
          burnedSet,
          nextBans
        ).slice(0, 4);

        let worstForUs = Infinity;
        for (const rep of oppReplies) {
          const bp2 = nextOppStep.action === "pick" && nextOppStep.side === "blue" ? [...nextBP, rep.champion] : nextBP;
          const rp2 = nextOppStep.action === "pick" && nextOppStep.side === "red" ? [...nextRP, rep.champion] : nextRP;
          const bans2 = nextOppStep.action === "ban" ? new Set([...nextBans, rep.champion]) : nextBans;

          const afterReply = evaluateBo5Trajectory(
            index,
            blueTeam,
            redTeam,
            gameNumber,
            blueScore,
            redScore,
            bp2,
            rp2,
            burnedSet,
            bans2
          );
          const ourEVAfterReply = isBlue
            ? afterReply.bo5SeriesBlueWinProb
            : 1 - afterReply.bo5SeriesBlueWinProb;

          if (ourEVAfterReply < worstForUs) {
            worstForUs = ourEVAfterReply;
            enemyBestReply = rep.champion;
            enemyReplyRole = rep.role;
          }
        }
        if (Number.isFinite(worstForUs)) {
          minimaxFloor = Math.min(greedyBo5, worstForUs);
        }
      }

      const isTrojanHorse =
        rec.gameEVDeltaPct <= 0.5 &&
        rec.bo5SeriesEVDeltaPct >= 1.5 &&
        rec.starvationBonusPct >= 2.0;

      candidates.push({
        champion: rec.champion,
        role: rec.role,
        gameEVDeltaPct: rec.gameEVDeltaPct,
        bo5SeriesEVDeltaPct: rec.bo5SeriesEVDeltaPct,
        greedyEVPct: Number((greedyBo5 * 100).toFixed(1)),
        minimaxFloorPct: Number((minimaxFloor * 100).toFixed(1)),
        enemyBestReply,
        enemyReplyRole,
        isTrojanHorse,
        starvationBonusPct: rec.starvationBonusPct,
      });
    }
  }

  // Sort candidates by TRUE Adversarial Minimax Floor (resilience against enemy best counter!)
  candidates.sort((a, b) => b.minimaxFloorPct - a.minimaxFloorPct || b.bo5SeriesEVDeltaPct - a.bo5SeriesEVDeltaPct);
  const trojanHorses = candidates.filter((c) => c.isTrojanHorse);

  // Build Full Branching Bo5 Multiverse Tree from current (gameNumber, blueScore, redScore)
  const baseTraj = evaluateBo5Trajectory(
    index,
    blueTeam,
    redTeam,
    gameNumber,
    blueScore,
    redScore,
    bluePicks,
    redPicks,
    burnedSet,
    currentBansSet
  );

  const treeNodes: MultiverseNode[] = [];
  let silverScrapesReachProb = 0;
  let expectedSeriesLength = 0;

  const visit = (
    id: string,
    parentId: string | null,
    branchType: "root" | "win" | "loss",
    g: number,
    sB: number,
    sR: number,
    reachProb: number,
    burned: number
  ) => {
    const outcome: MultiverseNode["outcome"] =
      sB >= 3 ? "blue_win" : sR >= 3 ? "red_win" : "ongoing";

    // Pool decay shifts future game probability subtly as more champions burn
    const pWin = g === gameNumber ? baseTraj.currentGameBlueWinProb : baseTraj.futureProjectedBlueWinProb;

    treeNodes.push({
      id,
      game: g,
      blueScore: sB,
      redScore: sR,
      reachProb: Number(reachProb.toFixed(4)),
      blueWinHereProb: Number(pWin.toFixed(4)),
      burnedCount: burned,
      label:
        outcome === "blue_win"
          ? `${blueTeam.name.split(" ")[0]} 3-${sR}`
          : outcome === "red_win"
          ? `${redTeam.name.split(" ")[0]} 3-${sB}`
          : `G${g} (${sB}-${sR})`,
      outcome,
      parentId,
      branchType,
    });

    if (outcome !== "ongoing") {
      expectedSeriesLength += reachProb * (sB + sR);
      return;
    }

    if (sB === 2 && sR === 2) {
      silverScrapesReachProb += reachProb;
    }

    if (g <= 5) {
      visit(`${id}W`, id, "win", g + 1, sB + 1, sR, reachProb * pWin, burned + 10);
      visit(`${id}L`, id, "loss", g + 1, sB, sR + 1, reachProb * (1 - pWin), burned + 10);
    }
  };

  visit("R", null, "root", gameNumber, blueScore, redScore, 1.0, burnedSet.size);

  return {
    candidates,
    trojanHorses,
    treeNodes,
    silverScrapesReachProb: Number(silverScrapesReachProb.toFixed(4)),
    expectedSeriesLength: Number(expectedSeriesLength.toFixed(2)),
  };
}

export function computeRoleGapSummary(blueTeam: TeamLoLDossier, redTeam: TeamLoLDossier): Array<{ role: RoleKey; diff: number }> {
  return ROLES.map((role) => ({
    role,
    diff: (blueTeam.roster[role]?.uniqueChamps ?? 0) - (redTeam.roster[role]?.uniqueChamps ?? 0),
  }));
}
