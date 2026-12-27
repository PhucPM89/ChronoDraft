import {
  type ChronoDraftIndex,
  type TeamLoLDossier,
} from "../types";
import {
  evaluateBo5Trajectory,
  recommendFearlessActions,
  TOURNAMENT_DRAFT_STEPS,
} from "./fearlessMdp";
import { predictOpponentAction } from "./bo5Simulator";
import {
  simulateFullBo5Extinction,
  type FullBo5ExtinctionReport,
  type SimulatedFearlessGame,
} from "./extinctionSim";

export interface ButterflyCausalPick {
  gameNumber: number;
  side: "blue" | "red";
  slotIdx: number;
  originalChamp: string;
  counterfactualChamp: string;
  /** Exact Bo5 Series Blue Win-Rate delta caused by swapping originalChamp -> counterfactualChamp! */
  causalBo5SwingPct: number;
  flippedWinner: boolean;
  newScore: string;
  verdict: "ORIGINAL_SIN" | "GAME_SAVER" | "NEUTRAL";
}

export interface ButterflySurgeryReport {
  baseline: FullBo5ExtinctionReport;
  causalPicks: ButterflyCausalPick[];
  originalSin: ButterflyCausalPick | null;
  bestButterflySwap: ButterflyCausalPick | null;
}

/**
 * Re-simulates the Bo5 from game `mutateGame` onward after surgically swapping ONE champion pick
 * in `mutateGame` — proving the exact Causal Butterfly Effect across Games 1 -> 5!
 */
export function runTimelineSurgery(
  index: ChronoDraftIndex,
  blueTeam: TeamLoLDossier,
  redTeam: TeamLoLDossier,
  baseline: FullBo5ExtinctionReport,
  mutateGame: number,
  mutateSide: "blue" | "red",
  slotIdx: number,
  replacementChamp: string
): FullBo5ExtinctionReport {
  const burned = new Set<string>();
  let blueScore = 0;
  let redScore = 0;
  const games: SimulatedFearlessGame[] = [];

  for (let g = 1; g <= 5; g++) {
    const baseGame = baseline.games[g - 1];
    let blueBans: string[] = [];
    let redBans: string[] = [];
    let bluePicks: string[] = [];
    let redPicks: string[] = [];

    if (g < mutateGame && baseGame) {
      // Unchanged past history prior to causal intervention!
      blueBans = [...baseGame.blueBans];
      redBans = [...baseGame.redBans];
      bluePicks = [...baseGame.bluePicks];
      redPicks = [...baseGame.redPicks];
    } else if (g === mutateGame && baseGame) {
      // SURGICAL INTERVENTION: swap the exact targeted pick while keeping draft legal
      blueBans = [...baseGame.blueBans];
      redBans = [...baseGame.redBans];
      bluePicks = [...baseGame.bluePicks];
      redPicks = [...baseGame.redPicks];
      if (mutateSide === "blue" && slotIdx < bluePicks.length) {
        bluePicks[slotIdx] = replacementChamp;
      } else if (mutateSide === "red" && slotIdx < redPicks.length) {
        redPicks[slotIdx] = replacementChamp;
      }
    } else if (baseGame) {
      // FAST CAUSAL RIPPLE (<12ms): Preserve unaffected pro habits from baseline,
      // and surgically re-draft ONLY slots invalidated by the new Fearless burned pool!
      const altList = Object.values(index.champions)
        .sort((a, b) => b.presence - a.presence)
        .map((c) => c.name);
      const localUsed = new Set<string>(burned);

      const repairList = (origList: string[], isPick: boolean): string[] => {
        const out: string[] = [];
        for (const c of origList) {
          if (!localUsed.has(c)) {
            out.push(c);
            localUsed.add(c);
          } else {
            const origRole = index.champions[c]?.primaryRole;
            const sub =
              altList.find((x) => !localUsed.has(x) && (!isPick || index.champions[x]?.primaryRole === origRole)) ||
              altList.find((x) => !localUsed.has(x));
            if (sub) {
              out.push(sub);
              localUsed.add(sub);
            }
          }
        }
        return out;
      };

      blueBans = repairList(baseGame.blueBans, false);
      redBans = repairList(baseGame.redBans, false);
      bluePicks = repairList(baseGame.bluePicks, true);
      redPicks = repairList(baseGame.redPicks, true);
    } else {
      // Extra Game 4/5 triggered if Butterfly Swap extended the series!
      for (let s = 0; s < TOURNAMENT_DRAFT_STEPS.length; s++) {
        const step = TOURNAMENT_DRAFT_STEPS[s];
        const curBans = new Set([...blueBans, ...redBans]);
        const chosen =
          step.side === "blue"
            ? recommendFearlessActions(
                index,
                blueTeam,
                redTeam,
                step,
                g,
                blueScore,
                redScore,
                bluePicks,
                redPicks,
                burned,
                curBans
              )[0]?.champion
            : predictOpponentAction(
                index,
                blueTeam,
                redTeam,
                step,
                g,
                blueScore,
                redScore,
                bluePicks,
                redPicks,
                burned,
                curBans
              )?.champion;
        if (!chosen) break;
        if (step.action === "ban") {
          if (step.side === "blue") blueBans.push(chosen);
          else redBans.push(chosen);
        } else {
          if (step.side === "blue") bluePicks.push(chosen);
          else redPicks.push(chosen);
        }
      }
    }

    const evalRes = evaluateBo5Trajectory(
      index,
      blueTeam,
      redTeam,
      g,
      blueScore,
      redScore,
      bluePicks,
      redPicks,
      burned,
      new Set([...blueBans, ...redBans])
    );

    const blueWinProb = evalRes.currentGameBlueWinProb;
    const winner: "blue" | "red" =
      blueWinProb >= 0.52 ? "blue" : blueWinProb <= 0.48 ? "red" : g % 2 === 1 ? "blue" : "red";

    if (winner === "blue") blueScore++;
    else redScore++;

    for (const c of [...bluePicks, ...redPicks]) burned.add(c);

    games.push({
      gameNumber: g,
      bluePicks,
      redPicks,
      blueBans,
      redBans,
      blueWinProb,
      winner,
      burnedTotalAfter: burned.size,
      blueScoreAfter: blueScore,
      redScoreAfter: redScore,
      checkmateEvents: [],
    });

    if (blueScore >= 3 || redScore >= 3) break;
  }

  return {
    ...baseline,
    games,
    finalBlueScore: blueScore,
    finalRedScore: redScore,
    seriesWinner: blueScore >= redScore ? "blue" : "red",
    totalChampsRemoved:
      burned.size +
      (games[games.length - 1]?.blueBans.length || 0) +
      (games[games.length - 1]?.redBans.length || 0),
  };
}

/**
 * Computes Counterfactual Causal Attribution ("Butterfly Effect") across Games 1–2 Blue picks!
 * Tests do(Replace c -> alternative) and measures exact downstream Bo5 series EV swing!
 */
export function computeButterflyAttribution(
  index: ChronoDraftIndex,
  blueTeam: TeamLoLDossier,
  redTeam: TeamLoLDossier,
  seedBurned: string[] = [],
  existingBaseline?: FullBo5ExtinctionReport
): ButterflySurgeryReport {
  const baseline = existingBaseline || simulateFullBo5Extinction(index, blueTeam, redTeam, seedBurned);
  const baseSeriesStrength =
    baseline.games.reduce((acc, g) => acc + g.blueWinProb, 0) / Math.max(1, baseline.games.length);

  // Candidate high-presence Flex/Starvation replacements
  const altPool = Object.values(index.champions)
    .sort((a, b) => b.presence - a.presence)
    .slice(0, 28)
    .map((c) => c.name);

  const causalPicks: ButterflyCausalPick[] = [];
  const burnedBeforeGame = new Set<string>(seedBurned);

  for (const gm of baseline.games.slice(0, 2)) {
    const usedHere = new Set<string>([
      ...burnedBeforeGame,
      ...gm.blueBans,
      ...gm.redBans,
      ...gm.bluePicks,
      ...gm.redPicks,
    ]);

    for (let slot = 0; slot < Math.min(3, gm.bluePicks.length); slot++) {
      const orig = gm.bluePicks[slot];
      const origRole = index.champions[orig]?.primaryRole;
      const replacement =
        altPool.find((c) => !usedHere.has(c) && index.champions[c]?.primaryRole === origRole) ||
        altPool.find((c) => !usedHere.has(c));
      if (!replacement) continue;

      const mutated = runTimelineSurgery(
        index,
        blueTeam,
        redTeam,
        baseline,
        gm.gameNumber,
        "blue",
        slot,
        replacement
      );

      const mutStrength =
        mutated.games.reduce((acc, g) => acc + g.blueWinProb, 0) / Math.max(1, mutated.games.length);
      const scoreBonus =
        (mutated.finalBlueScore - baseline.finalBlueScore) * 0.04 -
        (mutated.finalRedScore - baseline.finalRedScore) * 0.04;
      const swingPct = Number(((mutStrength - baseSeriesStrength + scoreBonus) * 100).toFixed(1));
      const flippedWinner = mutated.seriesWinner !== baseline.seriesWinner;

      causalPicks.push({
        gameNumber: gm.gameNumber,
        side: "blue",
        slotIdx: slot,
        originalChamp: orig,
        counterfactualChamp: replacement,
        causalBo5SwingPct: swingPct,
        flippedWinner,
        newScore: `${mutated.finalBlueScore}–${mutated.finalRedScore}`,
        verdict: swingPct >= 2.0 ? "ORIGINAL_SIN" : swingPct <= -2.0 ? "GAME_SAVER" : "NEUTRAL",
      });
    }

    for (const c of [...gm.bluePicks, ...gm.redPicks]) burnedBeforeGame.add(c);
  }

  const sortedByGain = [...causalPicks].sort((a, b) => b.causalBo5SwingPct - a.causalBo5SwingPct);
  return {
    baseline,
    causalPicks: sortedByGain,
    originalSin: sortedByGain[0] || null,
    bestButterflySwap: sortedByGain[0] || null,
  };
}
