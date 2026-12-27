import { ROLES, type ChampionMeta, type RoleKey, type TeamLoLDossier } from "../types";

export interface FlexAssignmentResult {
  assignment: Partial<Record<RoleKey, string>>;
  confidence: number;
  flexAmbiguityBits: number;
  flexChampions: string[];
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
 * Exact Bipartite Maximum-Likelihood Role Disambiguation Solver (checks all 5! = 120 assignments in <0.1ms).
 * Fuses global GRID champion-role distribution with the team's player-specific champion mastery!
 */
export function solveFlexRoles(
  pickedChamps: string[],
  champions: Record<string, ChampionMeta>,
  team?: TeamLoLDossier | null
): FlexAssignmentResult {
  const unique = pickedChamps.slice(0, 5);
  if (unique.length === 0) {
    return { assignment: {}, confidence: 1, flexAmbiguityBits: 0, flexChampions: [] };
  }

  const scoreChampInRole = (cname: string, role: RoleKey): number => {
    const meta = champions[cname];
    const globalP = Math.max(0.015, meta?.roles[role] ?? (meta?.primaryRole === role ? 0.8 : 0.02));
    const player = team?.roster[role];
    const playerMatch = player?.pool.find((p) => p.champion === cname);
    const playerBoost = playerMatch ? 0.35 + Math.min(0.65, playerMatch.games / 12) : 0;
    return Math.log(globalP + playerBoost);
  };

  let bestScore = -Infinity;
  let secondScore = -Infinity;
  let bestPerm: RoleKey[] = ROLES;

  for (const perm of ROLE_PERMS) {
    let sc = 0;
    for (let i = 0; i < unique.length; i++) {
      sc += scoreChampInRole(unique[i], perm[i]);
    }
    if (sc > bestScore) {
      secondScore = bestScore;
      bestScore = sc;
      bestPerm = perm;
    } else if (sc > secondScore) {
      secondScore = sc;
    }
  }

  const assignment: Partial<Record<RoleKey, string>> = {};
  for (let i = 0; i < unique.length; i++) {
    assignment[bestPerm[i]] = unique[i];
  }

  const margin = bestScore - (Number.isFinite(secondScore) ? secondScore : bestScore - 3);
  const confidence = Number((1 / (1 + Math.exp(-margin))).toFixed(3));
  const flexChampions = unique.filter((c) => (champions[c]?.flexEntropy ?? 0) >= 0.45);
  const flexAmbiguityBits = Number(
    unique.reduce((acc, c) => acc + (champions[c]?.flexEntropy ?? 0), 0).toFixed(2)
  );

  return { assignment, confidence, flexAmbiguityBits, flexChampions };
}
