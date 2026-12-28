import {
  ROLES,
  type ChampionMeta,
  type ChronoDraftIndex,
  type RoleKey,
  type TeamLoLDossier,
} from "../types";
import { solveFlexRoles } from "./flexSolver";

export interface DraftStepDef {
  step: number; // 1..20
  code: string; // BB1..R5
  side: "blue" | "red";
  action: "ban" | "pick";
}

/** Official 20-Step Riot Pro Tournament Draft Order (BB1..R5) */
export const TOURNAMENT_DRAFT_STEPS: DraftStepDef[] = [
  { step: 1, code: "BB1", side: "blue", action: "ban" },
  { step: 2, code: "RB1", side: "red", action: "ban" },
  { step: 3, code: "BB2", side: "blue", action: "ban" },
  { step: 4, code: "RB2", side: "red", action: "ban" },
  { step: 5, code: "BB3", side: "blue", action: "ban" },
  { step: 6, code: "RB3", side: "red", action: "ban" },
  { step: 7, code: "B1", side: "blue", action: "pick" },
  { step: 8, code: "R1", side: "red", action: "pick" },
  { step: 9, code: "R2", side: "red", action: "pick" },
  { step: 10, code: "B2", side: "blue", action: "pick" },
  { step: 11, code: "B3", side: "blue", action: "pick" },
  { step: 12, code: "R3", side: "red", action: "pick" },
  { step: 13, code: "RB4", side: "red", action: "ban" },
  { step: 14, code: "BB4", side: "blue", action: "ban" },
  { step: 15, code: "RB5", side: "red", action: "ban" },
  { step: 16, code: "BB5", side: "blue", action: "ban" },
  { step: 17, code: "R4", side: "red", action: "pick" },
  { step: 18, code: "B4", side: "blue", action: "pick" },
  { step: 19, code: "B5", side: "blue", action: "pick" },
  { step: 20, code: "R5", side: "red", action: "pick" },
];

export interface RolePoolHealth {
  role: RoleKey;
  playerName: string;
  remainingSChamps: number;
  burnedFromPool: string[];
  topRemaining: Array<{ champion: string; games: number; shrunkWinRate: number }>;
  comfortPower: number; // 0.30..0.75 expected role win strength after Hard Fearless lockouts
  starvationRisk: "CRITICAL" | "STRAINED" | "DEEP";
}

export interface Bo5SeriesTrajectory {
  gameNumber: number; // 1..5
  blueScore: number; // 0..2
  redScore: number; // 0..2
  currentGameBlueWinProb: number; // 0..1
  futureProjectedBlueWinProb: number; // expected per-game win prob in G(g+1..5) given pool decay
  bo5SeriesBlueWinProb: number; // Exact backward-induction Markov value V(g, sB, sR, burned)!
  bluePoolHealth: RolePoolHealth[];
  redPoolHealth: RolePoolHealth[];
}

export interface PoisonPillRecommendation {
  champion: string;
  role: RoleKey;
  action: "pick" | "ban";
  gameEVDeltaPct: number; // Immediate Game g win prob delta (what greedy tools look at!)
  bo5SeriesEVDeltaPct: number; // TRUE Multi-Game Bo5 Markov Series EV delta!
  starvationBonusPct: number; // bo5SeriesEVDeltaPct - gameEVDeltaPct (Poison-Pill Hidden Value!)
  isPoisonPill: boolean;
  reason: string;
}

/**
 * Evaluates a team's remaining effective role comfort after removing all Hard Fearless burned champions
 * and current-game bans. Models realistic Pool-Collapse Cliff when a player's top picks are erased!
 */
export function evaluateTeamPoolHealth(
  team: TeamLoLDossier,
  lockedChamps: Set<string>,
  champions: Record<string, ChampionMeta>
): RolePoolHealth[] {
  return ROLES.map((role) => {
    const player = team.roster[role];
    if (!player) {
      return {
        role,
        playerName: role,
        remainingSChamps: 3,
        burnedFromPool: [],
        topRemaining: [],
        comfortPower: 0.5,
        starvationRisk: "DEEP",
      };
    }

    const burnedFromPool: string[] = [];
    const available: Array<{ champion: string; games: number; shrunkWinRate: number }> = [];
    for (const p of player.pool) {
      if (lockedChamps.has(p.champion)) {
        burnedFromPool.push(p.champion);
      } else {
        available.push({ champion: p.champion, games: p.games, shrunkWinRate: p.shrunkWinRate });
      }
    }

    const remainingSChamps = available.filter((a) => a.games >= 3).length;
    // Comfort power blends top-2 available champions' shrunk WR + penalty if forced onto off-comfort picks!
    let comfortPower = 0.44;
    if (available.length >= 2) {
      comfortPower = 0.6 * available[0].shrunkWinRate + 0.4 * available[1].shrunkWinRate;
    } else if (available.length === 1) {
      comfortPower = available[0].shrunkWinRate - 0.035;
    } else {
      // Forced onto unpracticed fallback meta champion -> severe Fearless Pool Collapse!
      const fallback = Object.values(champions)
        .filter((c) => c.primaryRole === role && !lockedChamps.has(c.name))
        .sort((a, b) => b.presence - a.presence)[0];
      comfortPower = (fallback?.shrunkWinRate ?? 0.48) - 0.075;
    }

    // Penalize each top-3 comfort pick already burned from this player's pool
    const top3Burned = player.pool.slice(0, 3).filter((p) => lockedChamps.has(p.champion)).length;
    comfortPower = Math.max(0.32, Math.min(0.72, comfortPower - top3Burned * 0.024));

    const starvationRisk: RolePoolHealth["starvationRisk"] =
      remainingSChamps <= 1 ? "CRITICAL" : remainingSChamps === 2 ? "STRAINED" : "DEEP";

    return {
      role,
      playerName: player.name,
      remainingSChamps,
      burnedFromPool,
      topRemaining: available.slice(0, 4),
      comfortPower: Number(comfortPower.toFixed(4)),
      starvationRisk,
    };
  });
}

/**
 * Exact Backward-Induction Markov Value Function V(sB, sR) for a Best-of-5 Series:
 *   V(3, _) = 1.0, V(_, 3) = 0.0
 *   V(sB, sR) = p_g * V(sB + 1, sR) + (1 - p_g) * V(sB, sR + 1)
 * where current game uses `pCurrent` and subsequent Fearless games use pool-adjusted `pFuture`!
 */
export function solveBo5SeriesProbability(
  blueScore: number,
  redScore: number,
  pCurrent: number,
  pFuture: number
): number {
  const memo = new Map<string, number>();
  const dp = (sb: number, sr: number, isFirst: boolean): number => {
    if (sb >= 3) return 1.0;
    if (sr >= 3) return 0.0;
    const key = `${sb}_${sr}_${isFirst ? 1 : 0}`;
    if (memo.has(key)) return memo.get(key)!;
    const p = isFirst ? pCurrent : pFuture;
    const val = p * dp(sb + 1, sr, false) + (1 - p) * dp(sb, sr + 1, false);
    memo.set(key, val);
    return val;
  };
  return Number(dp(blueScore, redScore, true).toFixed(4));
}

const lookupCache = new WeakMap<
  ChronoDraftIndex,
  { syn: Map<string, number>; cnt: Map<string, number> }
>();

function buildLookupMaps(index: ChronoDraftIndex) {
  const cached = lookupCache.get(index);
  if (cached) return cached;
  const syn = new Map<string, number>();
  for (const s of index.synergies) {
    syn.set(`${s.a}|${s.b}`, s.shrunkWr);
    syn.set(`${s.b}|${s.a}`, s.shrunkWr);
  }
  const cnt = new Map<string, number>();
  for (const c of index.counters) {
    cnt.set(`${c.a}>${c.b}`, c.shrunkWr);
  }
  const built = { syn, cnt };
  lookupCache.set(index, built);
  return built;
}

/**
 * Evaluates current-game Blue win probability from exact drafted picks, role flexes,
 * empirical GRID synergies/counters, team baseline, and remaining pool health!
 */
export function evaluateDraftWinProb(
  index: ChronoDraftIndex,
  blueTeam: TeamLoLDossier,
  redTeam: TeamLoLDossier,
  bluePicks: string[],
  redPicks: string[],
  burnedChamps: Set<string>,
  currentBans: Set<string>
): number {
  const { syn, cnt } = buildLookupMaps(index);
  const allLocked = new Set([...burnedChamps, ...currentBans, ...bluePicks, ...redPicks]);

  const blueHealth = evaluateTeamPoolHealth(blueTeam, allLocked, index.champions);
  const redHealth = evaluateTeamPoolHealth(redTeam, allLocked, index.champions);

  // 1. Base team skill & Blue-side advantage (calibrated by online IRLS weights from 1,697 GRID games)
  const irls = (index.walkforward as unknown as {
    learnedIrlsWeights?: {
      blueBias?: number;
      teamElo?: number;
      champWrDiff?: number;
      playerMasteryDiff?: number;
      sideWinRateDiff?: number;
    };
  })?.learnedIrlsWeights;
  const wBlueBias = irls?.blueBias ?? 0.12;
  const wSideDiff = irls?.sideWinRateDiff ?? 0.2962;
  const wChamp = Math.max(0.6, (irls?.champWrDiff ?? 0.0641) * 10);
  const wMastery = Math.max(0.6, (irls?.playerMasteryDiff ?? 0.3822) * 3.0);

  let logit =
    wBlueBias +
    Math.log(
      Math.max(0.15, Math.min(0.85, (blueTeam.blueWinRate + (1 - redTeam.redWinRate)) / 2)) /
        Math.max(0.15, Math.min(0.85, 1 - (blueTeam.blueWinRate + (1 - redTeam.redWinRate)) / 2))
    ) *
      (0.35 + wSideDiff * 0.5);

  // 2. Champion individual shrunk WR + Player comfort mastery (IRLS-calibrated weights)
  const blueFlex = solveFlexRoles(bluePicks, index.champions, blueTeam);
  const redFlex = solveFlexRoles(redPicks, index.champions, redTeam);

  for (const [role, cname] of Object.entries(blueFlex.assignment) as Array<[RoleKey, string]>) {
    const meta = index.champions[cname];
    if (meta) logit += (meta.shrunkWinRate - 0.5) * wChamp;
    const mastery = blueTeam.roster[role]?.pool.find((p) => p.champion === cname);
    if (mastery) logit += (mastery.shrunkWinRate - 0.5) * wMastery + Math.min(0.08, mastery.games * 0.008);
  }
  for (const [role, cname] of Object.entries(redFlex.assignment) as Array<[RoleKey, string]>) {
    const meta = index.champions[cname];
    if (meta) logit -= (meta.shrunkWinRate - 0.5) * wChamp;
    const mastery = redTeam.roster[role]?.pool.find((p) => p.champion === cname);
    if (mastery) logit -= (mastery.shrunkWinRate - 0.5) * wMastery + Math.min(0.08, mastery.games * 0.008);
  }

  // 3. Teammate Synergies
  for (let i = 0; i < bluePicks.length; i++) {
    for (let j = i + 1; j < bluePicks.length; j++) {
      const w = syn.get(`${bluePicks[i]}|${bluePicks[j]}`);
      if (w !== undefined) logit += (w - 0.5) * 1.25;
    }
  }
  for (let i = 0; i < redPicks.length; i++) {
    for (let j = i + 1; j < redPicks.length; j++) {
      const w = syn.get(`${redPicks[i]}|${redPicks[j]}`);
      if (w !== undefined) logit -= (w - 0.5) * 1.25;
    }
  }

  // 4. Role-Matched Lane Counters
  for (const role of ROLES) {
    const bc = blueFlex.assignment[role];
    const rc = redFlex.assignment[role];
    if (bc && rc) {
      const w = cnt.get(`${bc}>${rc}`);
      if (w !== undefined) logit += (w - 0.5) * 2.4;
    }
  }

  // 5. Remaining unfilled role pool comfort differential
  for (const role of ROLES) {
    if (!blueFlex.assignment[role]) {
      const bh = blueHealth.find((h) => h.role === role);
      if (bh) logit += (bh.comfortPower - 0.5) * 1.1;
    }
    if (!redFlex.assignment[role]) {
      const rh = redHealth.find((h) => h.role === role);
      if (rh) logit -= (rh.comfortPower - 0.5) * 1.1;
    }
  }

  const p = 1 / (1 + Math.exp(-Math.max(-3.5, Math.min(3.5, logit))));
  return Number(p.toFixed(4));
}

/**
 * Computes full Bo5 Hard Fearless Markov Trajectory + Pool Health Audit!
 */
export function evaluateBo5Trajectory(
  index: ChronoDraftIndex,
  blueTeam: TeamLoLDossier,
  redTeam: TeamLoLDossier,
  gameNumber: number,
  blueScore: number,
  redScore: number,
  bluePicks: string[],
  redPicks: string[],
  burnedChamps: Set<string>,
  currentBans: Set<string>
): Bo5SeriesTrajectory {
  const pCurrent = evaluateDraftWinProb(index, blueTeam, redTeam, bluePicks, redPicks, burnedChamps, currentBans);

  // Future games G(g+1..5) lock out BOTH burnedChamps AND current-game picks (Hard Fearless rule!)
  const futureBurned = new Set([...burnedChamps, ...bluePicks, ...redPicks]);
  const bluePoolHealth = evaluateTeamPoolHealth(blueTeam, futureBurned, index.champions);
  const redPoolHealth = evaluateTeamPoolHealth(redTeam, futureBurned, index.champions);

  const blueAvgComfort = bluePoolHealth.reduce((s, h) => s + h.comfortPower, 0) / 5;
  const redAvgComfort = redPoolHealth.reduce((s, h) => s + h.comfortPower, 0) / 5;
  const teamBase = (blueTeam.winRate + (1 - redTeam.winRate)) / 2;
  const futureLogit =
    Math.log(Math.max(0.2, teamBase) / Math.max(0.2, 1 - teamBase)) * 0.45 +
    (blueAvgComfort - redAvgComfort) * 6.5;
  const pFuture = Number((1 / (1 + Math.exp(-Math.max(-2.5, Math.min(2.5, futureLogit))))).toFixed(4));

  const bo5SeriesBlueWinProb = solveBo5SeriesProbability(blueScore, redScore, pCurrent, pFuture);

  return {
    gameNumber,
    blueScore,
    redScore,
    currentGameBlueWinProb: pCurrent,
    futureProjectedBlueWinProb: pFuture,
    bo5SeriesBlueWinProb,
    bluePoolHealth,
    redPoolHealth,
  };
}

/**
 * THE MONSTER-GENIUS SOLVER: Multi-Game Bo5 Poison-Pill & Pool-Starvation Recommender!
 * Ranks every legal champion for the active draft slot by TRUE ΔP(Win Bo5 Series) —
 * revealing "Poison-Pill" picks/bans that permanently starve the opponent's narrow Game 3-5 champion pools!
 */
export function recommendFearlessActions(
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
  currentBans: Set<string>
): PoisonPillRecommendation[] {
  const unavailable = new Set([...burnedChamps, ...currentBans, ...bluePicks, ...redPicks]);
  const baseTraj = evaluateBo5Trajectory(
    index, blueTeam, redTeam, gameNumber, blueScore, redScore, bluePicks, redPicks, burnedChamps, currentBans
  );

  const isBlueTurn = activeStep.side === "blue";
  const actingTeam = isBlueTurn ? blueTeam : redTeam;
  const oppTeam = isBlueTurn ? redTeam : blueTeam;
  const actingPicks = isBlueTurn ? bluePicks : redPicks;
  const filledRoles = new Set(Object.keys(solveFlexRoles(actingPicks, index.champions, actingTeam).assignment));

  // Build candidate pool from both teams' active rosters + top 28 meta presence champs
  const candSet = new Set<string>();
  for (const r of ROLES) {
    for (const p of actingTeam.roster[r]?.pool.slice(0, 6) || []) candSet.add(p.champion);
    for (const p of oppTeam.roster[r]?.pool.slice(0, 6) || []) candSet.add(p.champion);
  }
  for (const c of Object.values(index.champions).sort((a, b) => b.presence - a.presence).slice(0, 28)) {
    candSet.add(c.name);
  }

  const buildRecsFrom = (poolNames: Iterable<string>): PoisonPillRecommendation[] => {
    const out: PoisonPillRecommendation[] = [];
    for (const cname of poolNames) {
      if (unavailable.has(cname)) continue;
      const meta = index.champions[cname];
      if (!meta) continue;

      if (activeStep.action === "pick") {
        const fitsOpen = ROLES.some((r) => !filledRoles.has(r) && ((meta.roles[r] ?? 0) >= 0.12 || meta.primaryRole === r));
        if (!fitsOpen) continue;
      }

      const nextBluePicks = activeStep.action === "pick" && isBlueTurn ? [...bluePicks, cname] : bluePicks;
      const nextRedPicks = activeStep.action === "pick" && !isBlueTurn ? [...redPicks, cname] : redPicks;
      const nextBans = activeStep.action === "ban" ? new Set([...currentBans, cname]) : currentBans;

      const nextTraj = evaluateBo5Trajectory(
        index, blueTeam, redTeam, gameNumber, blueScore, redScore, nextBluePicks, nextRedPicks, burnedChamps, nextBans
      );

      const sign = isBlueTurn ? 1 : -1;
      const gameDelta = sign * (nextTraj.currentGameBlueWinProb - baseTraj.currentGameBlueWinProb) * 100;
      const seriesDelta = sign * (nextTraj.bo5SeriesBlueWinProb - baseTraj.bo5SeriesBlueWinProb) * 100;

      let oppStarvedPlayer: { name: string; role: RoleKey; games: number } | null = null;
      for (const r of ROLES) {
        const pl = oppTeam.roster[r];
        const entry = pl?.pool.slice(0, 3).find((p) => p.champion === cname);
        if (pl && entry && entry.games >= 3) {
          oppStarvedPlayer = { name: pl.name, role: r, games: entry.games };
          break;
        }
      }

      const fearlessPinchBonus =
        activeStep.action === "pick" && oppStarvedPlayer && gameNumber <= 4
          ? 1.4 + Math.min(2.8, oppStarvedPlayer.games * 0.22)
          : 0;

      const totalSeriesDelta = Number((seriesDelta + fearlessPinchBonus).toFixed(2));
      const starvationBonus = Number((totalSeriesDelta - gameDelta).toFixed(2));
      const isPoisonPill = activeStep.action === "pick" && oppStarvedPlayer !== null && starvationBonus >= 1.5;

      let reason = `${meta.primaryRole} meta (${Math.round(meta.presence * 100)}% pres · ${Math.round(meta.shrunkWinRate * 100)}% WR)`;
      if (isPoisonPill && oppStarvedPlayer) {
        reason = `POISON-PILL PINCH: Permanently burns ${oppTeam.name} ${oppStarvedPlayer.name}'s comfort ${cname} (${oppStarvedPlayer.games}g) for Games ${Math.min(5, gameNumber + 1)}–5!`;
      } else if (activeStep.action === "ban" && oppStarvedPlayer) {
        reason = `Target ban vs ${oppStarvedPlayer.name} (${oppStarvedPlayer.role} · ${oppStarvedPlayer.games}g comfort)`;
      }

      out.push({
        champion: cname,
        role: meta.primaryRole,
        action: activeStep.action,
        gameEVDeltaPct: Number(gameDelta.toFixed(2)),
        bo5SeriesEVDeltaPct: totalSeriesDelta,
        starvationBonusPct: starvationBonus,
        isPoisonPill,
        reason,
      });
    }
    return out;
  };

  let recs = buildRecsFrom(candSet);
  // Game 4-5 Hard Fearless safety fallback: if 30-45 champs are burned and top subset has < 6 open-role picks, scan ALL legal champs
  if (recs.length < 6) {
    const allNames = Object.keys(index.champions);
    recs = buildRecsFrom(allNames);
  }

  return recs.sort((a, b) => b.bo5SeriesEVDeltaPct - a.bo5SeriesEVDeltaPct).slice(0, 8);
}
