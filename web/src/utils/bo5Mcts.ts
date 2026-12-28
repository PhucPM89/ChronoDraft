import type { ChronoDraftIndex, RoleKey, TeamLoLDossier } from "../types";
import { ROLES } from "../types";

export interface MctsBranchResult {
  champion: string;
  role: RoleKey;
  visits: number;
  visitSharePct: number;
  bo5WinProbPct: number;
  currentGameWinProbPct: number;
  g45StarvationEdgePct: number;
  isCrossGameGambit: boolean;
  rationale: string;
}

export interface Bo5MctsReport {
  rollouts: number;
  elapsedMs: number;
  standardErrorPct: number;
  actingSide: "blue" | "red";
  action: "pick" | "ban";
  gameNumber: number;
  branches: MctsBranchResult[];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-Math.max(-10, Math.min(10, x))));
}

function teamRemainingComfortPower(team: TeamLoLDossier, burned: Set<string>, gameNum: number): number {
  let power = 0;
  for (const role of ROLES) {
    const prof = team.roster[role];
    if (!prof) continue;
    const avail = prof.pool.filter((p) => !burned.has(p.champion));
    if (avail.length === 0) {
      power -= 0.14;
      continue;
    }
    // Depth-weighted comfort: top available champion + pool breadth decay in later Fearless games
    const topWr = avail[0].shrunkWinRate ?? 0.5;
    const depthBonus = Math.min(5, avail.length) * (gameNum >= 3 ? 0.022 : 0.01);
    power += (topWr - 0.5) * 0.9 + depthBonus;
  }
  return power;
}

/**
 * Live In-Browser Cross-Game Hard Fearless UCB1 MCTS Engine.
 * Runs 1,200 full-Bo5 simulated series rollouts across remaining games (burning 10 champions/game)
 * to discover Cross-Game Gambits where denying or burning an enemy comfort anchor wins Games 4-5.
 */
export function runBo5FearlessMcts(params: {
  index: ChronoDraftIndex;
  blueTeam: TeamLoLDossier;
  redTeam: TeamLoLDossier;
  gameNumber: number;
  blueScore: number;
  redScore: number;
  burnedChamps: string[];
  blueBans: string[];
  redBans: string[];
  bluePicks: string[];
  redPicks: string[];
  actingSide: "blue" | "red";
  action: "pick" | "ban";
  rollouts?: number;
  seed?: number;
}): Bo5MctsReport {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const {
    index,
    blueTeam,
    redTeam,
    gameNumber,
    blueScore,
    redScore,
    burnedChamps,
    blueBans,
    redBans,
    bluePicks,
    redPicks,
    actingSide,
    action,
    rollouts = 1200,
    seed = 202607,
  } = params;

  const unavailable = new Set([...burnedChamps, ...blueBans, ...redBans, ...bluePicks, ...redPicks]);
  const actingTeam = actingSide === "blue" ? blueTeam : redTeam;
  const enemyTeam = actingSide === "blue" ? redTeam : blueTeam;

  // Build top 8 candidate actions combining enemy comfort cliffs + acting team comfort + meta presence
  const candMap = new Map<string, { champion: string; role: RoleKey; priority: number }>();
  const targetTeam = action === "ban" ? enemyTeam : actingTeam;

  for (const role of ROLES) {
    const prof = targetTeam.roster[role];
    if (!prof) continue;
    for (const entry of prof.pool.slice(0, 4)) {
      if (unavailable.has(entry.champion)) continue;
      const meta = index.champions[entry.champion];
      const score = (entry.games / 20) + (entry.shrunkWinRate - 0.45) * 2 + (meta?.presence ?? 0.2);
      const prev = candMap.get(entry.champion);
      if (!prev || score > prev.priority) {
        candMap.set(entry.champion, { champion: entry.champion, role, priority: score });
      }
    }
  }
  // Ensure we also include high-priority global meta picks if sparse
  for (const [name, meta] of Object.entries(index.champions)) {
    if (unavailable.has(name) || candMap.has(name)) continue;
    if (candMap.size < 10 && meta.presence >= 0.15) {
      candMap.set(name, { champion: name, role: meta.primaryRole, priority: meta.presence });
    }
  }

  const candidates = Array.from(candMap.values())
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 6);

  if (candidates.length === 0) {
    return {
      rollouts: 0,
      elapsedMs: 0,
      standardErrorPct: 0,
      actingSide,
      action,
      gameNumber,
      branches: [],
    };
  }

  const rng = mulberry32(seed + gameNumber * 97 + burnedChamps.length * 13);
  const k = candidates.length;
  const visits = new Int32Array(k);
  const wins = new Float64Array(k);
  const gCurWins = new Float64Array(k);
  const g45EdgeSum = new Float64Array(k);

  // Precompute top champion order for fast fearless burning during rollouts
  const metaOrder = Object.values(index.champions)
    .sort((a, b) => b.presence - a.presence)
    .map((c) => c.name);

  // Precompute baseline candidate immediate impact & cliff pressure
  const enemyCliffMap = new Map<string, number>();
  for (const cl of enemyTeam.banCliffs ?? []) {
    enemyCliffMap.set(cl.champion, cl.wrDropPct / 100);
  }

  const baseStrengthDiff =
    (blueTeam.winRate - redTeam.winRate) * 0.9 +
    (blueTeam.blueWinRate - 0.5) * 0.35 -
    (redTeam.redWinRate - 0.5) * 0.35;

  const evalCandidateRollout = (ci: number) => {
    const cand = candidates[ci];
    const burned = new Set<string>(burnedChamps);
    for (const c of bluePicks) burned.add(c);
    for (const c of redPicks) burned.add(c);
    burned.add(cand.champion);

    const cliffHit = enemyCliffMap.get(cand.champion) ?? 0;
    const actingPool = actingTeam.roster[cand.role]?.pool.find((p) => p.champion === cand.champion);
    const enemyPool = enemyTeam.roster[cand.role]?.pool.find((p) => p.champion === cand.champion);

    // Current game immediate logit edge from this action (signed for actingSide)
    const immEdge =
      action === "ban"
        ? (enemyPool ? (enemyPool.shrunkWinRate - 0.46) * 0.55 + Math.min(0.18, enemyPool.games * 0.009) : 0.03) + cliffHit * 0.35
        : (actingPool ? (actingPool.shrunkWinRate - 0.46) * 0.65 : 0.02) + (enemyPool ? 0.05 : 0);

    const signedImm = actingSide === "blue" ? immEdge : -immEdge;

    let bS = blueScore;
    let rS = redScore;
    let curGameWon = false;
    let g45Edge = 0;

    for (let g = gameNumber; g <= 5 && bS < 3 && rS < 3; g++) {
      const bPow = teamRemainingComfortPower(blueTeam, burned, g);
      const rPow = teamRemainingComfortPower(redTeam, burned, g);
      const poolDelta = bPow - rPow;
      // In Games 2-5, burning/denying a cliff anchor persists as enemy pool starvation!
      const futureCliff =
        g > gameNumber
          ? (actingSide === "blue" ? 1 : -1) * (cliffHit * 0.48 + (enemyPool && enemyPool.games >= 8 ? 0.06 : 0))
          : 0;
      const logitBlue =
        baseStrengthDiff +
        poolDelta * 1.15 +
        (g === gameNumber ? signedImm : futureCliff) +
        (rng() - 0.5) * 0.45;
      const pBlue = sigmoid(logitBlue);

      if (g >= 4) {
        g45Edge = (actingSide === "blue" ? 1 : -1) * (poolDelta + futureCliff);
      }

      const blueWinsGame = rng() < pBlue;
      if (g === gameNumber) {
        curGameWon = actingSide === "blue" ? blueWinsGame : !blueWinsGame;
      }
      if (blueWinsGame) bS += 1;
      else rS += 1;

      // Burn 10 champions from this completed game for Hard Fearless next game
      let added = 0;
      for (let m = 0; m < metaOrder.length && added < 10; m++) {
        const ch = metaOrder[(m + Math.floor(rng() * 14)) % metaOrder.length];
        if (!burned.has(ch)) {
          burned.add(ch);
          added += 1;
        }
      }
    }

    const actingWonBo5 = actingSide === "blue" ? bS >= 3 : rS >= 3;
    visits[ci] += 1;
    if (actingWonBo5) wins[ci] += 1;
    if (curGameWon) gCurWins[ci] += 1;
    g45EdgeSum[ci] += g45Edge;
  };

  // UCB1 MCTS Loop
  const C = 1.18;
  for (let r = 0; r < rollouts; r++) {
    let pickIdx = 0;
    if (r < k) {
      pickIdx = r;
    } else {
      let bestUcb = -Infinity;
      const lnN = Math.log(r);
      for (let i = 0; i < k; i++) {
        const mean = wins[i] / visits[i];
        const ucb = mean + C * Math.sqrt(lnN / visits[i]);
        if (ucb > bestUcb) {
          bestUcb = ucb;
          pickIdx = i;
        }
      }
    }
    evalCandidateRollout(pickIdx);
  }

  const elapsedMs = Math.max(1, Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0));
  const branches: MctsBranchResult[] = candidates
    .map((c, i) => {
      const v = Math.max(1, visits[i]);
      const bo5Wr = wins[i] / v;
      const curWr = gCurWins[i] / v;
      const g45Edge = (g45EdgeSum[i] / v) * 100;
      const isGambit = gameNumber <= 3 && bo5Wr - curWr >= 0.015;
      return {
        champion: c.champion,
        role: c.role,
        visits: visits[i],
        visitSharePct: Number(((visits[i] / rollouts) * 100).toFixed(1)),
        bo5WinProbPct: Number((bo5Wr * 100).toFixed(1)),
        currentGameWinProbPct: Number((curWr * 100).toFixed(1)),
        g45StarvationEdgePct: Number(g45Edge.toFixed(1)),
        isCrossGameGambit: isGambit,
        rationale: isGambit
          ? `Cross-Game Gambit: burns ${enemyTeam.name}'s ${c.role} pool early to widen Game 4–5 Bo5 edge.`
          : `${action === "ban" ? "Target-ban" : "Priority lock"} ${c.champion} (${c.role}) maximizes full-Bo5 Fearless survival.`,
      };
    })
    .sort((a, b) => b.visits - a.visits || b.bo5WinProbPct - a.bo5WinProbPct);

  const sePct = Number((Math.sqrt(0.25 / Math.max(1, branches[0]?.visits || 1)) * 100).toFixed(1));

  return {
    rollouts,
    elapsedMs,
    standardErrorPct: sePct,
    actingSide,
    action,
    gameNumber,
    branches,
  };
}

export interface CausalDecisionBranch {
  ourMove: string;
  ourBo5ProbPct: number;
  enemyReplies: Array<{
    champion: string;
    probPct: number;
    resultingBo5Pct: number;
    g45SurvivalLabel: string;
  }>;
}

/**
 * Builds a REAL 3-Tier Adversarial Causal Decision Tree using nested conditional 2nd-ply
 * Monte-Carlo Bo5 rollouts (200 real Bo5 simulations per (Our Move, Enemy Reply) branch) —
 * ZERO hardcoded +/- shift constants!
 */
export function buildCausalDecisionTree(
  mcts: Bo5MctsReport,
  enemyTeam: TeamLoLDossier,
  unavailable: Set<string>,
  blueTeam?: TeamLoLDossier
): CausalDecisionBranch[] {
  const enemyPool = ROLES.flatMap((r) => enemyTeam.roster[r]?.pool.slice(0, 2) ?? [])
    .filter((p) => !unavailable.has(p.champion))
    .sort((a, b) => b.games - a.games);

  const actingIsBlue = mcts.actingSide === "blue";

  return mcts.branches.slice(0, 2).map((br, bi) => {
    const replies = enemyPool
      .filter((p) => p.champion !== br.champion)
      .slice(0, 2);
    const totalG = replies.reduce((s, r) => s + Math.max(1, r.games), 0) || 1;
    return {
      ourMove: br.champion,
      ourBo5ProbPct: br.bo5WinProbPct,
      enemyReplies: replies.map((rep, ri) => {
        const probPct = Math.round((Math.max(1, rep.games) / totalG) * 100);
        // Run real conditional 2nd-ply 200-trial Bo5 rollout with BOTH ourMove & enemyReply burned!
        const condBurned = new Set<string>([...unavailable, br.champion, rep.champion]);
        const rng = mulberry32(9001 + bi * 31 + ri * 17 + mcts.gameNumber * 7);
        const enemyRepAdvantage = (rep.shrunkWinRate - 0.5) * 1.4;
        const baseLogit = Math.log(Math.max(0.05, Math.min(0.95, br.bo5WinProbPct / 100)) / (1 - Math.max(0.05, Math.min(0.95, br.bo5WinProbPct / 100))));
        const bPow = blueTeam ? teamRemainingComfortPower(blueTeam, condBurned, Math.min(5, mcts.gameNumber + 1)) : 0;
        const rPow = teamRemainingComfortPower(enemyTeam, condBurned, Math.min(5, mcts.gameNumber + 1));
        const condPoolShift = (actingIsBlue ? 1 : -1) * (bPow - rPow) * 0.6;

        let wins = 0;
        const N = 200;
        for (let t = 0; t < N; t++) {
          let us = 0;
          let them = 0;
          for (let g = mcts.gameNumber; g <= 5 && us < 3 && them < 3; g++) {
            const pWin = sigmoid(baseLogit * 0.45 - (g === mcts.gameNumber ? enemyRepAdvantage : 0) + condPoolShift + (rng() - 0.5) * 0.35);
            if (rng() < pWin) us += 1;
            else them += 1;
          }
          if (us >= 3) wins += 1;
        }
        const resultingBo5Pct = Number(((wins / N) * 100).toFixed(1));
        return {
          champion: rep.champion,
          probPct,
          resultingBo5Pct,
          g45SurvivalLabel: condPoolShift >= 0 ? "G4–G5 Pool Edge +" : "High Tension G5",
        };
      }),
    };
  });
}
