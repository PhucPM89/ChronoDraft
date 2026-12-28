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
  resultingBo5DeltaPct: number; // acting side's Bo5 EV delta after both our move AND opp's reply
}

export interface ExpectimaxRecommendation extends PoisonPillRecommendation {
  expectimaxBo5DeltaPct: number; // True 2-ply E[V(s o a o b)] - V(s)
  worstReplyDeltaPct: number; // Minimax floor against opponent's sharpest reply
  oppReplyStepCode: string | null;
  topReply: ExpectimaxReplyBranch | null;
}

/**
 * TRUE 2-PLY ADVERSARIAL EXPECTIMAX HARD FEARLESS SOLVER (ChronoDraft v4.0)
 *
 * Unlike 1-ply greedy recommenders that ignore the opponent's immediate counter-reply
 * (e.g., walking straight into a counter-pick on R1/R2 or B2/B3), this solver:
 *  1) Evaluates top candidate actions `a` for the acting side.
 *  2) Looks ahead to the next opposing turn `nextOppStep`.
 *  3) Builds a softmax opponent reply distribution `P_opp(b | s, a)` over their top-3 Fearless replies.
 *  4) Computes exact 2-ply Expectimax `sum_b P_opp(b | s, a) * V_Bo5(s o a o b)` AND Minimax worst-case floor.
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

  // Find the next opposing turn in the official 20-step riot draft sequence
  const nextOppStep =
    TOURNAMENT_DRAFT_STEPS.find(
      (s) => s.step > activeStep.step && s.side !== activeStep.side
    ) ?? null;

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
      };
    }

    // Softmax probability weights over opponent's top-3 Fearless counter-replies (temperature = 1.6)
    const maxScore = Math.max(...oppReplies.map((r) => r.bo5SeriesEVDeltaPct));
    const weights = oppReplies.map((r) => Math.exp((r.bo5SeriesEVDeltaPct - maxScore) / 1.6));
    const wSum = weights.reduce((a, b) => a + b, 0) || 1;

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
      };
    });

    const expectedAfterReply = branches.reduce(
      (acc, br) => acc + br.prob * br.resultingBo5DeltaPct,
      0
    );
    const worstReply = Math.min(...branches.map((br) => br.resultingBo5DeltaPct));
    // Blend exact 2-ply expectation with Hard Fearless starvation bonus from rec
    const pinchCarry = Math.max(0, rec.starvationBonusPct) * 0.45;

    return {
      ...rec,
      expectimaxBo5DeltaPct: Number((expectedAfterReply + pinchCarry).toFixed(2)),
      worstReplyDeltaPct: Number(worstReply.toFixed(2)),
      oppReplyStepCode: nextOppStep.code,
      topReply: branches[0] ?? null,
    };
  });

  return out.sort((a, b) => b.expectimaxBo5DeltaPct - a.expectimaxBo5DeltaPct);
}
