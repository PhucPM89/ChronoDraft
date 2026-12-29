import type { ChronoDraftIndex, TeamLoLDossier } from "../types";
import {
  evaluateBo5Trajectory,
  recommendFearlessActions,
  TOURNAMENT_DRAFT_STEPS,
  type DraftStepDef,
  type PoisonPillRecommendation,
} from "./fearlessMdp";

export interface ExpectimaxReplyBranch {
  champion: string;
  prob: number; // 0..1 softmax probability of opponent reply
  resultingBo5DeltaPct: number; // acting side's Bo5 EV delta after move + opp reply (+ optimal 3rd-ply counter-reply)
  counterReplyChampion?: string | null;
  counterReplyStepCode?: string | null;
}

export interface ExpectimaxRecommendation extends PoisonPillRecommendation {
  expectimaxBo5DeltaPct: number; // True 3-ply E[max_c V(s o a o b o c)] - V(s) (zero magic constant double-counting!)
  worstReplyDeltaPct: number; // Minimax floor against opponent's sharpest reply
  oppReplyStepCode: string | null;
  topReply: ExpectimaxReplyBranch | null;
  searchDepthPlies: number; // 1, 2, or 3 exact plies evaluated
  bestCounterReply?: {
    stepCode: string;
    champion: string;
    resultingBo5DeltaPct: number;
  } | null;
}

/**
 * TRUE 3-PLY ADVERSARIAL EXPECTIMAX HARD FEARLESS SOLVER (ChronoDraft v18.0)
 *
 * Upgraded from v4.0 2-ply (which previously carried a +0.45*starvationBonusPct double-count):
 *  1) Evaluates top candidate actions `a` for the acting side.
 *  2) Looks ahead to the next opposing turn `nextOppStep` and computes softmax reply distribution `P_opp(b | s, a)`.
 *  3) Looks a 3rd ply ahead to our immediate counter-reply turn `nextOurStep` (`max_c V_Bo5(s o a o b o c)`),
 *     measuring true recovery/punish potential without ANY hardcoded starvation multiplier
 *     (`evaluateBo5Trajectory` already integrates full Game 2..5 Hard Fearless Markov exhaustion!).
 */
export function solveTwoPlyExpectimax(
  index: ChronoDraftIndex,
  blueTeam: TeamLoLDossier,
  redTeam: TeamLoLDossier,
  activeStep: DraftStepDef,
  gameNumber: number,
  blueScore: number,
  redScore: number,
  bluePicks: string[],
  redPicks: string[],
  burnedChamps: Set<string>,
  currentBans: Set<string>,
  topCandidates = 6
): ExpectimaxRecommendation[] {
  const baseRecs = recommendFearlessActions(
    index,
    blueTeam,
    redTeam,
    activeStep,
    gameNumber,
    blueScore,
    redScore,
    bluePicks,
    redPicks,
    burnedChamps,
    currentBans
  ).slice(0, topCandidates);

  if (baseRecs.length === 0) return [];

  const baseTraj = evaluateBo5Trajectory(
    index,
    blueTeam,
    redTeam,
    gameNumber,
    blueScore,
    redScore,
    bluePicks,
    redPicks,
    burnedChamps,
    currentBans
  );

  const isBlue = activeStep.side === "blue";
  const sign = isBlue ? 1 : -1;

  // Next opposing turn (Ply 2) and our subsequent counter-reply turn (Ply 3)
  const nextOppStep =
    TOURNAMENT_DRAFT_STEPS.find(
      (s) => s.step > activeStep.step && s.side !== activeStep.side
    ) ?? null;
  const nextOurStep = nextOppStep
    ? TOURNAMENT_DRAFT_STEPS.find(
        (s) => s.step > nextOppStep.step && s.side === activeStep.side
      ) ?? null
    : null;

  const out: ExpectimaxRecommendation[] = baseRecs.map((rec) => {
    const nextBluePicks =
      activeStep.action === "pick" && isBlue ? [...bluePicks, rec.champion] : bluePicks;
    const nextRedPicks =
      activeStep.action === "pick" && !isBlue ? [...redPicks, rec.champion] : redPicks;
    const nextBans =
      activeStep.action === "ban" ? new Set([...currentBans, rec.champion]) : currentBans;

    if (!nextOppStep) {
      return {
        ...rec,
        expectimaxBo5DeltaPct: rec.bo5SeriesEVDeltaPct,
        worstReplyDeltaPct: rec.bo5SeriesEVDeltaPct,
        oppReplyStepCode: null,
        topReply: null,
        searchDepthPlies: 1,
        bestCounterReply: null,
      };
    }

    const oppReplies = recommendFearlessActions(
      index,
      blueTeam,
      redTeam,
      nextOppStep,
      gameNumber,
      blueScore,
      redScore,
      nextBluePicks,
      nextRedPicks,
      burnedChamps,
      nextBans
    ).slice(0, 3);

    if (oppReplies.length === 0) {
      return {
        ...rec,
        expectimaxBo5DeltaPct: rec.bo5SeriesEVDeltaPct,
        worstReplyDeltaPct: rec.bo5SeriesEVDeltaPct,
        oppReplyStepCode: nextOppStep.code,
        topReply: null,
        searchDepthPlies: 1,
        bestCounterReply: null,
      };
    }

    // Softmax probability weights over opponent's top-3 Fearless replies (temperature = 1.6)
    const maxScore = Math.max(...oppReplies.map((r) => r.bo5SeriesEVDeltaPct));
    const weights = oppReplies.map((r) => Math.exp((r.bo5SeriesEVDeltaPct - maxScore) / 1.6));
    const wSum = weights.reduce((a, b) => a + b, 0) || 1;

    let actualDepth = 2;

    const branches: ExpectimaxReplyBranch[] = oppReplies.map((reply, idx) => {
      const prob = weights[idx] / wSum;
      const bBluePicks =
        nextOppStep.action === "pick" && nextOppStep.side === "blue"
          ? [...nextBluePicks, reply.champion]
          : nextBluePicks;
      const bRedPicks =
        nextOppStep.action === "pick" && nextOppStep.side === "red"
          ? [...nextRedPicks, reply.champion]
          : nextRedPicks;
      const bBans =
        nextOppStep.action === "ban"
          ? new Set([...nextBans, reply.champion])
          : nextBans;

      // Ply 3: Evaluate our optimal counter-reply `c` at `nextOurStep`!
      if (nextOurStep) {
        const ourCounters = recommendFearlessActions(
          index,
          blueTeam,
          redTeam,
          nextOurStep,
          gameNumber,
          blueScore,
          redScore,
          bBluePicks,
          bRedPicks,
          burnedChamps,
          bBans
        );
        const bestCounter = ourCounters[0];
        if (bestCounter) {
          actualDepth = 3;
          const cBluePicks =
            nextOurStep.action === "pick" && nextOurStep.side === "blue"
              ? [...bBluePicks, bestCounter.champion]
              : bBluePicks;
          const cRedPicks =
            nextOurStep.action === "pick" && nextOurStep.side === "red"
              ? [...bRedPicks, bestCounter.champion]
              : bRedPicks;
          const cBans =
            nextOurStep.action === "ban"
              ? new Set([...bBans, bestCounter.champion])
              : bBans;
          const ply3Traj = evaluateBo5Trajectory(
            index,
            blueTeam,
            redTeam,
            gameNumber,
            blueScore,
            redScore,
            cBluePicks,
            cRedPicks,
            burnedChamps,
            cBans
          );
          const ply3DeltaPct = Number(
            (sign * (ply3Traj.bo5SeriesBlueWinProb - baseTraj.bo5SeriesBlueWinProb) * 100).toFixed(2)
          );
          return {
            champion: reply.champion,
            prob: Number(prob.toFixed(3)),
            resultingBo5DeltaPct: ply3DeltaPct,
            counterReplyChampion: bestCounter.champion,
            counterReplyStepCode: nextOurStep.code,
          };
        }
      }

      const afterTraj = evaluateBo5Trajectory(
        index,
        blueTeam,
        redTeam,
        gameNumber,
        blueScore,
        redScore,
        bBluePicks,
        bRedPicks,
        burnedChamps,
        bBans
      );
      const deltaPct = Number(
        (sign * (afterTraj.bo5SeriesBlueWinProb - baseTraj.bo5SeriesBlueWinProb) * 100).toFixed(2)
      );
      return {
        champion: reply.champion,
        prob: Number(prob.toFixed(3)),
        resultingBo5DeltaPct: deltaPct,
        counterReplyChampion: null,
        counterReplyStepCode: null,
      };
    });

    const expectedAfterReply = branches.reduce(
      (acc, br) => acc + br.prob * br.resultingBo5DeltaPct,
      0
    );
    const worstReply = Math.min(...branches.map((br) => br.resultingBo5DeltaPct));
    const topBranch = branches[0] ?? null;

    return {
      ...rec,
      expectimaxBo5DeltaPct: Number(expectedAfterReply.toFixed(2)),
      worstReplyDeltaPct: Number(worstReply.toFixed(2)),
      oppReplyStepCode: nextOppStep.code,
      topReply: topBranch,
      searchDepthPlies: actualDepth,
      bestCounterReply:
        topBranch && topBranch.counterReplyChampion && topBranch.counterReplyStepCode
          ? {
              stepCode: topBranch.counterReplyStepCode,
              champion: topBranch.counterReplyChampion,
              resultingBo5DeltaPct: topBranch.resultingBo5DeltaPct,
            }
          : null,
    };
  });

  return out.sort((a, b) => b.expectimaxBo5DeltaPct - a.expectimaxBo5DeltaPct);
}
