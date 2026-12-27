import {
  ROLES,
  type ChronoDraftIndex,
  type RoleKey,
  type TeamLoLDossier,
} from "../types";
import {
  evaluateTeamPoolHealth,
  recommendFearlessActions,
  type DraftStepDef,
} from "./fearlessMdp";

export interface Bo5DepletionPoint {
  game: number; // 1..5
  burnedCount: number;
  blueComfortTotal: number;
  redComfortTotal: number;
  blueCriticalRoles: RoleKey[];
  redCriticalRoles: RoleKey[];
  projectedBlueWinProb: number;
}

export interface OpponentPrediction {
  champion: string;
  role: RoleKey;
  confidence: number;
  rationale: string;
}

/**
 * Predicts the opponent's most probable next Ban or Pick using their real GRID historical
 * target-ban DNA, player comfort pools, and remaining Hard Fearless availability.
 */
export function predictOpponentAction(
  index: ChronoDraftIndex,
  blueTeam: TeamLoLDossier,
  redTeam: TeamLoLDossier,
  step: DraftStepDef,
  gameNumber: number,
  blueScore: number,
  redScore: number,
  bluePicks: string[],
  redPicks: string[],
  burnedSet: Set<string>,
  currentBansSet: Set<string>
): OpponentPrediction | null {
  const unavailable = new Set([...burnedSet, ...currentBansSet, ...bluePicks, ...redPicks]);
  const actingTeam = step.side === "blue" ? blueTeam : redTeam;
  const oppTeam = step.side === "blue" ? redTeam : blueTeam;

  if (step.action === "ban") {
    // Score bans by opponent's historical bansAgainst + acting team's preferred bans + global priority
    let bestChamp = "";
    let bestScore = -1;
    let bestRole: RoleKey = "MID";
    let bestReason = "";

    const byMap = new Map(actingTeam.topBansByTeam.map((b) => [b.champion, b.rate]));
    const againstMap = new Map(oppTeam.topBansAgainstTeam.map((b) => [b.champion, b.rate]));

    for (const c of Object.values(index.champions)) {
      if (unavailable.has(c.name)) continue;
      const byRate = byMap.get(c.name) ?? 0;
      const agRate = againstMap.get(c.name) ?? 0;
      // Check if champion is a comfort carry on oppTeam
      let oppPlayerNote = "";
      let oppPoolBoost = 0;
      for (const r of ROLES) {
        const hit = oppTeam.roster[r]?.pool.find((p) => p.champion === c.name);
        if (hit && hit.games >= 4) {
          oppPoolBoost = Math.max(oppPoolBoost, (hit.games / 20) * hit.shrunkWinRate);
          oppPlayerNote = `${oppTeam.roster[r]?.name} (${hit.games}g)`;
        }
      }
      const sc = 0.45 * agRate + 0.30 * byRate + 0.35 * oppPoolBoost + 0.22 * c.presence;
      if (sc > bestScore) {
        bestScore = sc;
        bestChamp = c.name;
        bestRole = c.primaryRole;
        bestReason = oppPlayerNote
          ? `Target-denies ${oppPlayerNote} · ${Math.round(agRate * 100)}% ban-against rate`
          : `Priority ${c.primaryRole} meta ban (${Math.round(c.presence * 100)}% GRID presence)`;
      }
    }
    if (!bestChamp) return null;
    return {
      champion: bestChamp,
      role: bestRole,
      confidence: Math.min(0.92, Math.max(0.45, 0.5 + bestScore)),
      rationale: bestReason,
    };
  }

  // Pick step: leverage exact Bo5 Hard Fearless Markov recommender from acting team's POV
  const recs = recommendFearlessActions(
    index,
    blueTeam,
    redTeam,
    step,
    gameNumber,
    blueScore,
    redScore,
    bluePicks,
    redPicks,
    burnedSet,
    currentBansSet
  );
  if (recs.length === 0) return null;
  const top = recs[0];
  return {
    champion: top.champion,
    role: top.role,
    confidence: Math.min(0.94, Math.max(0.52, 0.62 + top.bo5SeriesEVDeltaPct / 30)),
    rationale: top.reason,
  };
}

/**
 * Projects Hard Fearless Champion Pool Depletion across Games 1 -> 5 (0 -> 40 burned champions).
 * Simulates greedy top-meta + comfort burn progression per game so coaches see the EXACT game
 * where either roster hits a CRITICAL comfort cliff before Silver Scrapes.
 */
export function simulateBo5PoolDepletion(
  index: ChronoDraftIndex,
  blueTeam: TeamLoLDossier,
  redTeam: TeamLoLDossier,
  currentGame: number,
  alreadyBurned: Set<string>,
  currentPicks: string[]
): Bo5DepletionPoint[] {
  const simBurned = new Set<string>(alreadyBurned);
  const points: Bo5DepletionPoint[] = [];

  const sortedMeta = Object.values(index.champions).sort((a, b) => b.presence - a.presence);

  for (let g = 1; g <= 5; g++) {
    if (g > currentGame) {
      // Simulate 10 champions permanently burned per prior unplayed game (1 per role per team)
      const burnTargets = g === currentGame + 1 && currentPicks.length > 0 ? [...currentPicks] : [];
      for (const c of burnTargets) simBurned.add(c);

      let needed = Math.max(0, 10 - burnTargets.length);
      for (const role of ROLES) {
        if (needed <= 0) break;
        for (const team of [blueTeam, redTeam]) {
          if (needed <= 0) break;
          const pick =
            team.roster[role]?.pool.find((p) => !simBurned.has(p.champion))?.champion ||
            sortedMeta.find((c) => c.primaryRole === role && !simBurned.has(c.name))?.name;
          if (pick) {
            simBurned.add(pick);
            needed--;
          }
        }
      }
    }

    const evalSet = g < currentGame ? new Set<string>(Array.from(alreadyBurned).slice(0, (g - 1) * 10)) : simBurned;
    const bHealth = evaluateTeamPoolHealth(blueTeam, evalSet, index.champions);
    const rHealth = evaluateTeamPoolHealth(redTeam, evalSet, index.champions);

    const bTotal = bHealth.reduce((s, h) => s + h.remainingSChamps, 0);
    const rTotal = rHealth.reduce((s, h) => s + h.remainingSChamps, 0);
    const bPower = bHealth.reduce((s, h) => s + h.comfortPower, 0) / 5;
    const rPower = rHealth.reduce((s, h) => s + h.comfortPower, 0) / 5;
    const baseDiff = (blueTeam.winRate - redTeam.winRate) * 0.75 + (bPower - rPower) * 1.6;
    const pBlue = 1 / (1 + Math.exp(-baseDiff * 3.2));

    points.push({
      game: g,
      burnedCount: evalSet.size,
      blueComfortTotal: bTotal,
      redComfortTotal: rTotal,
      blueCriticalRoles: bHealth.filter((h) => h.starvationRisk === "CRITICAL").map((h) => h.role),
      redCriticalRoles: rHealth.filter((h) => h.starvationRisk === "CRITICAL").map((h) => h.role),
      projectedBlueWinProb: Number(pBlue.toFixed(4)),
    });
  }

  return points;
}
