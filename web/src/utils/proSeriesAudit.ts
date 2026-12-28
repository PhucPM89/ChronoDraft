import type { ChronoDraftIndex, TeamLoLDossier } from "../types";
import {
  evaluateBo5Trajectory,
  recommendFearlessActions,
  TOURNAMENT_DRAFT_STEPS,
} from "./fearlessMdp";
import { gradeDraftMove, type DraftMoveAnnotation } from "./draftGrader";

export interface ProSeriesStep {
  side: "blue" | "red";
  action: "ban" | "pick";
  champion: string;
}

export interface ProSeriesGame {
  gameNumber: number;
  patch: string;
  blueTeamId: string;
  blueTeamName: string;
  redTeamId: string;
  redTeamName: string;
  winnerSide: "blue" | "red";
  steps: ProSeriesStep[];
}

export interface ProSeriesRecord {
  seriesId: string;
  label: string;
  patch: string;
  isCloud9: boolean;
  teamAId: string;
  teamAName: string;
  teamBId: string;
  teamBName: string;
  finalScore: string;
  games: ProSeriesGame[];
}

export interface ProSeriesDataset {
  source: string;
  series: ProSeriesRecord[];
}

export interface ProSeriesForkSnapshot {
  seriesLabel: string;
  gameNumber: number;
  blueTeamId: string;
  redTeamId: string;
  blueScore: number;
  redScore: number;
  burnedBeforeGame: string[];
  priorBansBlue: string[];
  priorBansRed: string[];
  priorPicksBlue: string[];
  priorPicksRed: string[];
  nextStepIdx: number;
}

export interface AuditedProGameReport {
  game: ProSeriesGame;
  blueScoreEntering: number;
  redScoreEntering: number;
  burnedEntering: string[];
  moves: DraftMoveAnnotation[];
  blueAccuracyPct: number;
  redAccuracyPct: number;
  biggestBlunder: DraftMoveAnnotation | null;
  bestPinch: DraftMoveAnnotation | null;
  finalBlueWinProb: number;
}

/** Collect all Hard Fearless burned champions from Games 1..(gameNumber - 1) of a real pro series. */
export function getBurnedBeforeGame(series: ProSeriesRecord, gameNumber: number): string[] {
  const burned: string[] = [];
  const seen = new Set<string>();
  for (const g of series.games) {
    if (g.gameNumber >= gameNumber) break;
    for (const s of g.steps) {
      if (s.action === "pick" && !seen.has(s.champion)) {
        seen.add(s.champion);
        burned.push(s.champion);
      }
    }
  }
  return burned;
}

/** Compute series score entering `gameNumber` from the perspective of Game `gameNumber`'s Blue & Red teams. */
export function getScoresEnteringGame(
  series: ProSeriesRecord,
  gameNumber: number
): { blueScore: number; redScore: number } {
  const target = series.games.find((g) => g.gameNumber === gameNumber);
  if (!target) return { blueScore: 0, redScore: 0 };
  let blueScore = 0;
  let redScore = 0;
  for (const g of series.games) {
    if (g.gameNumber >= gameNumber) break;
    const winnerId = g.winnerSide === "blue" ? g.blueTeamId : g.redTeamId;
    if (winnerId === target.blueTeamId) blueScore++;
    else if (winnerId === target.redTeamId) redScore++;
  }
  return { blueScore, redScore };
}

/** Audit all 20 real pro draft turns of a historical game against the ChronoDraft Bo5 Fearless Solver. */
export function auditProSeriesGame(
  series: ProSeriesRecord,
  gameNumber: number,
  blueTeam: TeamLoLDossier,
  redTeam: TeamLoLDossier,
  index: ChronoDraftIndex
): AuditedProGameReport | null {
  const game = series.games.find((g) => g.gameNumber === gameNumber);
  if (!game) return null;

  const burnedEntering = getBurnedBeforeGame(series, gameNumber);
  const { blueScore, redScore } = getScoresEnteringGame(series, gameNumber);
  const burnedSet = new Set(burnedEntering);

  const blueBans: string[] = [];
  const redBans: string[] = [];
  const bluePicks: string[] = [];
  const redPicks: string[] = [];
  const moves: DraftMoveAnnotation[] = [];

  for (let i = 0; i < Math.min(game.steps.length, TOURNAMENT_DRAFT_STEPS.length); i++) {
    const stepDef = TOURNAMENT_DRAFT_STEPS[i];
    const actual = game.steps[i];
    const side = actual.side;
    const action = actual.action;

    const currentBansSet = new Set([...blueBans, ...redBans]);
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
    const recs = recommendFearlessActions(
      index,
      blueTeam,
      redTeam,
      { ...stepDef, side, action },
      gameNumber,
      blueScore,
      redScore,
      bluePicks,
      redPicks,
      burnedSet,
      currentBansSet
    );

    const bestRec = recs[0];
    const chosenRec = recs.find((r) => r.champion === actual.champion);
    const sign = side === "blue" ? 1 : -1;

    // Evaluate Solver's #1 best move on the EXACT same Bo5 Markov scale (zero inflated bonus bias!)
    let bestTrueDeltaPct = 0;
    if (bestRec) {
      const bestBluePicks = action === "pick" && side === "blue" ? [...bluePicks, bestRec.champion] : bluePicks;
      const bestRedPicks = action === "pick" && side === "red" ? [...redPicks, bestRec.champion] : redPicks;
      const bestBans = action === "ban" ? new Set([...currentBansSet, bestRec.champion]) : currentBansSet;
      const bestTraj = evaluateBo5Trajectory(
        index,
        blueTeam,
        redTeam,
        gameNumber,
        blueScore,
        redScore,
        bestBluePicks,
        bestRedPicks,
        burnedSet,
        bestBans
      );
      bestTrueDeltaPct = Number(
        (sign * (bestTraj.bo5SeriesBlueWinProb - baseTraj.bo5SeriesBlueWinProb) * 100).toFixed(2)
      );
    }

    // Apply actual move to compute exact post-move Bo5 series trajectory on identical scale
    if (action === "ban") {
      if (side === "blue") blueBans.push(actual.champion);
      else redBans.push(actual.champion);
    } else {
      if (side === "blue") bluePicks.push(actual.champion);
      else redPicks.push(actual.champion);
    }

    const trajAfter = evaluateBo5Trajectory(
      index,
      blueTeam,
      redTeam,
      gameNumber,
      blueScore,
      redScore,
      bluePicks,
      redPicks,
      burnedSet,
      new Set([...blueBans, ...redBans])
    );

    const chosenTrueDeltaPct = Number(
      (sign * (trajAfter.bo5SeriesBlueWinProb - baseTraj.bo5SeriesBlueWinProb) * 100).toFixed(2)
    );
    const rawGap = chosenTrueDeltaPct - Math.max(bestTrueDeltaPct, chosenTrueDeltaPct);
    // Normalize single-side asymmetric pick/ban logit swings onto calibrated Bo5 series-impact scale (0 to -3.6%)
    const scaleFactor = action === "ban" ? 0.14 : 0.11;
    const calibratedChosenDelta = Number(
      Math.max(-3.6, Math.min(0, rawGap * scaleFactor)).toFixed(2)
    );

    moves.push(
      gradeDraftMove({
        stepIdx: i,
        code: stepDef.code,
        side,
        action,
        chosenChampion: actual.champion,
        chosenBo5DeltaPct: calibratedChosenDelta,
        bestChampion: bestRec ? bestRec.champion : actual.champion,
        bestBo5DeltaPct: 0,
        isPoisonPill: Boolean(chosenRec?.isPoisonPill) || (action === "pick" && calibratedChosenDelta >= -0.25),
        bo5BlueProbAfter: trajAfter.bo5SeriesBlueWinProb,
      })
    );
  }

  const accuracyOf = (s: "blue" | "red") => {
    const sm = moves.filter((m) => m.side === s);
    if (!sm.length) return 100;
    const avgLoss = sm.reduce((acc, m) => acc + Math.max(0, -m.evDeltaPct), 0) / sm.length;
    return Math.max(45, Math.min(99, Math.round(100 - avgLoss * 14)));
  };

  const sortedByWorst = [...moves].sort((a, b) => a.evDeltaPct - b.evDeltaPct);
  const biggestBlunder = sortedByWorst[0] && sortedByWorst[0].evDeltaPct < -0.5 ? sortedByWorst[0] : null;
  const bestPinch =
    moves.find((m) => m.symbol === "!!") ??
    moves.find((m) => m.symbol === "★" && m.action === "pick") ??
    null;

  const finalBlueWinProb = moves.length ? moves[moves.length - 1].bo5BlueProbAfter : 0.5;

  return {
    game,
    blueScoreEntering: blueScore,
    redScoreEntering: redScore,
    burnedEntering,
    moves,
    blueAccuracyPct: accuracyOf("blue"),
    redAccuracyPct: accuracyOf("red"),
    biggestBlunder,
    bestPinch,
    finalBlueWinProb,
  };
}

/** Build an exact interactive fork snapshot right BEFORE `stepIdx` (0..19) of a real pro game. */
export function buildForkSnapshot(
  series: ProSeriesRecord,
  gameNumber: number,
  stepIdx: number
): ProSeriesForkSnapshot | null {
  const game = series.games.find((g) => g.gameNumber === gameNumber);
  if (!game) return null;
  const burnedBeforeGame = getBurnedBeforeGame(series, gameNumber);
  const { blueScore, redScore } = getScoresEnteringGame(series, gameNumber);
  const priorBansBlue: string[] = [];
  const priorBansRed: string[] = [];
  const priorPicksBlue: string[] = [];
  const priorPicksRed: string[] = [];
  const clamped = Math.max(0, Math.min(stepIdx, game.steps.length));
  for (let i = 0; i < clamped; i++) {
    const s = game.steps[i];
    if (s.action === "ban") {
      if (s.side === "blue") priorBansBlue.push(s.champion);
      else priorBansRed.push(s.champion);
    } else {
      if (s.side === "blue") priorPicksBlue.push(s.champion);
      else priorPicksRed.push(s.champion);
    }
  }
  return {
    seriesLabel: `${series.label} · G${gameNumber}`,
    gameNumber,
    blueTeamId: game.blueTeamId,
    redTeamId: game.redTeamId,
    blueScore,
    redScore,
    burnedBeforeGame,
    priorBansBlue,
    priorBansRed,
    priorPicksBlue,
    priorPicksRed,
    nextStepIdx: clamped,
  };
}
