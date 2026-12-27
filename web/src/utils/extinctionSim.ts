import {
  ROLES,
  type ChampionMeta,
  type ChronoDraftIndex,
  type RoleKey,
  type TeamLoLDossier,
} from "../types";
import {
  evaluateBo5Trajectory,
  recommendFearlessActions,
  TOURNAMENT_DRAFT_STEPS,
} from "./fearlessMdp";
import { predictOpponentAction } from "./bo5Simulator";

export interface ExactEntropyReport {
  blueEntropyBits: number;
  redEntropyBits: number;
  entropyAdvantageBits: number; // Positive = Blue hides more role info than Red!
  blindCounterRegretTaxPct: number; // Estimated opponent counter-pick EV tax from flex ambiguity
  topAmbiguousChamps: Array<{ champion: string; plausibleRoles: RoleKey[] }>;
}

export interface PlayerExtinctionPoint {
  role: RoleKey;
  playerName: string;
  comfortTotal: number;
  comfortLeftByGame: number[]; // length 5 (G1..G5)
  extinctionGame: number | null; // First game where comfortLeft <= 0 ("CHECKMATE")
}

export interface SimulatedFearlessGame {
  gameNumber: number;
  bluePicks: string[];
  redPicks: string[];
  blueBans: string[];
  redBans: string[];
  blueWinProb: number;
  winner: "blue" | "red";
  burnedTotalAfter: number;
  blueScoreAfter: number;
  redScoreAfter: number;
  checkmateEvents: string[];
}

export interface FullBo5ExtinctionReport {
  games: SimulatedFearlessGame[];
  finalBlueScore: number;
  finalRedScore: number;
  seriesWinner: "blue" | "red";
  totalChampsRemoved: number; // Burned across games + final game bans
  bluePlayers: PlayerExtinctionPoint[];
  redPlayers: PlayerExtinctionPoint[];
  firstExtinctionAlert: string | null;
}

function permutations<T>(arr: T[]): T[][] {
  if (arr.length <= 1) return [arr];
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i++) {
    const rest = [...arr.slice(0, i), ...arr.slice(i + 1)];
    for (const p of permutations(rest)) out.push([arr[i], ...p]);
  }
  return out;
}

const ROLE_PERMS: RoleKey[][] = permutations(ROLES);

/**
 * Exact Boltzmann-Shannon Role Assignment Entropy H(Roles | Picks) over all 5! = 120 role permutations.
 * Quantifies hidden-information Flex Deception Warfare in pro LoL drafting!
 */
export function computeExactRoleEntropy(
  pickedChamps: string[],
  champions: Record<string, ChampionMeta>,
  team?: TeamLoLDossier | null
): { entropyBits: number; plausibleByChamp: Array<{ champion: string; plausibleRoles: RoleKey[] }> } {
  const unique = pickedChamps.slice(0, 5);
  if (unique.length === 0) return { entropyBits: 0, plausibleByChamp: [] };

  const logWeights: number[] = [];
  let maxLog = -Infinity;

  for (const perm of ROLE_PERMS) {
    let sc = 0;
    for (let i = 0; i < unique.length; i++) {
      const cname = unique[i];
      const role = perm[i];
      const meta = champions[cname];
      const globalP = Math.max(0.015, meta?.roles[role] ?? (meta?.primaryRole === role ? 0.8 : 0.02));
      const player = team?.roster[role];
      const playerMatch = player?.pool.find((p) => p.champion === cname);
      const boost = playerMatch ? 0.35 + Math.min(0.65, playerMatch.games / 12) : 0;
      sc += Math.log(globalP + boost);
    }
    logWeights.push(sc);
    if (sc > maxLog) maxLog = sc;
  }

  let z = 0;
  const probs = logWeights.map((lw) => {
    const w = Math.exp(lw - maxLog);
    z += w;
    return w;
  });

  let H = 0;
  // Marginal role probabilities per champion
  const marginals = unique.map(() => ({ TOP: 0, JGL: 0, MID: 0, BOT: 0, SUP: 0 } as Record<RoleKey, number>));
  for (let k = 0; k < probs.length; k++) {
    const p = probs[k] / (z || 1);
    if (p > 1e-9) {
      H -= p * Math.log2(p);
      const perm = ROLE_PERMS[k];
      for (let i = 0; i < unique.length; i++) {
        marginals[i][perm[i]] += p;
      }
    }
  }

  // Deduplicate identical permutations when <5 champs picked (subtract log2((5-k)!))
  let unusedFact = 1;
  for (let f = 2; f <= 5 - unique.length; f++) unusedFact *= f;
  const trueBits = Math.max(0, H - Math.log2(unusedFact));

  const plausibleByChamp = unique
    .map((champion, i) => ({
      champion,
      plausibleRoles: ROLES.filter((r) => marginals[i][r] >= 0.16),
    }))
    .filter((x) => x.plausibleRoles.length >= 2);

  return { entropyBits: Number(trueBits.toFixed(2)), plausibleByChamp };
}

export function computeDraftInfoWarfare(
  index: ChronoDraftIndex,
  blueTeam: TeamLoLDossier,
  redTeam: TeamLoLDossier,
  bluePicks: string[],
  redPicks: string[]
): ExactEntropyReport {
  const b = computeExactRoleEntropy(bluePicks, index.champions, blueTeam);
  const r = computeExactRoleEntropy(redPicks, index.champions, redTeam);
  const adv = Number((b.entropyBits - r.entropyBits).toFixed(2));
  // Each bit of unrevealed flex entropy imposes ~1.65% counter-pick regret tax on blind replies
  const tax = Number((Math.max(0, adv) * 1.65).toFixed(1));
  return {
    blueEntropyBits: b.entropyBits,
    redEntropyBits: r.entropyBits,
    entropyAdvantageBits: adv,
    blindCounterRegretTaxPct: tax,
    topAmbiguousChamps: b.plausibleByChamp,
  };
}

/**
 * FULL 100-STEP Bo5 HARD FEARLESS EXTINCTION SIMULATOR (G1 -> G5)
 * Executes every single ban and pick across an entire Best-of-5 series (up to 100 steps!)
 * using the Markov Bo5 Solver + Opponent AI, tracking real-time comfort-pool extinction
 * across all 10 pro players to detect exact "DRAFT CHECKMATE" collapse points!
 */
export function simulateFullBo5Extinction(
  index: ChronoDraftIndex,
  blueTeam: TeamLoLDossier,
  redTeam: TeamLoLDossier,
  seedBurned: string[] = []
): FullBo5ExtinctionReport {
  const burned = new Set<string>(seedBurned);
  let blueScore = 0;
  let redScore = 0;
  const games: SimulatedFearlessGame[] = [];

  const blueComfortLeft: Record<RoleKey, number[]> = { TOP: [], JGL: [], MID: [], BOT: [], SUP: [] };
  const redComfortLeft: Record<RoleKey, number[]> = { TOP: [], JGL: [], MID: [], BOT: [], SUP: [] };
  let firstExtinctionAlert: string | null = null;

  for (let g = 1; g <= 5; g++) {
    const blueBans: string[] = [];
    const redBans: string[] = [];
    const bluePicks: string[] = [];
    const redPicks: string[] = [];

    for (let s = 0; s < TOURNAMENT_DRAFT_STEPS.length; s++) {
      const step = TOURNAMENT_DRAFT_STEPS[s];
      const curBans = new Set([...blueBans, ...redBans]);
      let chosen: string | undefined;

      if (step.side === "blue") {
        const recs = recommendFearlessActions(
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
        );
        chosen = recs[0]?.champion;
      } else {
        const pred = predictOpponentAction(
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
        );
        chosen = pred?.champion;
      }

      if (!chosen) break;
      if (step.action === "ban") {
        if (step.side === "blue") blueBans.push(chosen);
        else redBans.push(chosen);
      } else {
        if (step.side === "blue") bluePicks.push(chosen);
        else redPicks.push(chosen);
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

    // Deterministic high-drama Bo5 progression: winner follows true model probability with slight G2/G4 swing
    const blueWinProb = evalRes.currentGameBlueWinProb;
    const winner: "blue" | "red" =
      blueWinProb >= 0.52 ? "blue" : blueWinProb <= 0.48 ? "red" : g % 2 === 1 ? "blue" : "red";

    if (winner === "blue") blueScore++;
    else redScore++;

    // Burn all 10 picked champions permanently for Hard Fearless!
    for (const c of [...bluePicks, ...redPicks]) burned.add(c);

    // Measure post-game remaining comfort pools (champions with >=2 pro games for each player)
    const checkmateEvents: string[] = [];
    for (const role of ROLES) {
      const bp = blueTeam.roster[role];
      const bComfort = (bp?.pool || []).filter((p) => p.games >= 2);
      const bRem = bComfort.filter((p) => !burned.has(p.champion)).length;
      blueComfortLeft[role].push(bRem);
      if (bRem === 0 && bComfort.length > 0) {
        const msg = `G${g}: ${blueTeam.name} ${bp?.name || role} (${role}) HIT 0 COMFORT PICKS!`;
        checkmateEvents.push(msg);
        if (!firstExtinctionAlert) firstExtinctionAlert = msg;
      }

      const rp = redTeam.roster[role];
      const rComfort = (rp?.pool || []).filter((p) => p.games >= 2);
      const rRem = rComfort.filter((p) => !burned.has(p.champion)).length;
      redComfortLeft[role].push(rRem);
      if (rRem === 0 && rComfort.length > 0) {
        const msg = `G${g}: ${redTeam.name} ${rp?.name || role} (${role}) CHECKMATED (0 comfort left)!`;
        checkmateEvents.push(msg);
        if (!firstExtinctionAlert) firstExtinctionAlert = msg;
      }
    }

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
      checkmateEvents,
    });

    if (blueScore >= 3 || redScore >= 3) break;
  }

  const buildPlayers = (
    team: TeamLoLDossier,
    counts: Record<RoleKey, number[]>
  ): PlayerExtinctionPoint[] =>
    ROLES.map((role) => {
      const pl = team.roster[role];
      const comfortTotal = (pl?.pool || []).filter((p) => p.games >= 2).length;
      const arr = counts[role];
      const extIdx = arr.findIndex((c) => c === 0 && comfortTotal > 0);
      return {
        role,
        playerName: pl?.name || role,
        comfortTotal,
        comfortLeftByGame: arr,
        extinctionGame: extIdx >= 0 ? extIdx + 1 : null,
      };
    });

  return {
    games,
    finalBlueScore: blueScore,
    finalRedScore: redScore,
    seriesWinner: blueScore >= redScore ? "blue" : "red",
    totalChampsRemoved: burned.size + (games[games.length - 1]?.blueBans.length || 0) + (games[games.length - 1]?.redBans.length || 0),
    bluePlayers: buildPlayers(blueTeam, blueComfortLeft),
    redPlayers: buildPlayers(redTeam, redComfortLeft),
    firstExtinctionAlert,
  };
}
