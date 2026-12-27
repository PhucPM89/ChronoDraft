import type { ChronoDraftIndex, RoleKey } from "../types";

export interface MetaGraphNode {
  id: string;
  role: RoleKey;
  presence: number;
  winRate: number;
  x: number; // normalized 0..1 layout coordinate
  y: number;
  degree: number;
  hubCentrality: number; // Graph betweenness/weighted degree proxy: how much the meta collapses if burned!
  status: "available" | "burned" | "banned" | "blue_pick" | "red_pick";
}

export interface MetaGraphEdge {
  source: string;
  target: string;
  kind: "synergy" | "counter";
  weight: number; // lift or edge strength
}

export interface MetaGraphResult {
  nodes: MetaGraphNode[];
  edges: MetaGraphEdge[];
  networkIntegrityPct: number; // % of meta synergy backbone still alive (drops sharply by Game 4-5!)
  topKeystoneTarget: { champion: string; role: RoleKey; centralityScore: number } | null;
}

/**
 * HARD FEARLESS PRO META CONSTELLATION & GRAPH-CENTRALITY KEYSTONE ENGINE (ChronoDraft v11)
 *
 * Constructs the real 1,697-game GRID champion synergy & matchup network, computes weighted
 * hub centrality for every active pro champion, and measures real-time Meta Network Integrity
 * as Hard Fearless permanently burns champions out of Games 1 -> 5!
 */
export function buildFearlessMetaGraph(
  index: ChronoDraftIndex,
  burnedSet: Set<string>,
  bannedSet: Set<string>,
  bluePicks: string[],
  redPicks: string[]
): MetaGraphResult {
  const blueSet = new Set(bluePicks);
  const redSet = new Set(redPicks);

  // Select top 36 pro meta hubs (so Game 3–5 Hard Fearless still shows live secondary constellation links alongside burned hubs!)
  const topChamps = Object.values(index.champions)
    .sort((a, b) => b.presence - a.presence)
    .slice(0, 36);

  const champSet = new Set(topChamps.map((c) => c.name));
  for (const p of [...bluePicks, ...redPicks]) {
    if (index.champions[p] && !champSet.has(p)) {
      topChamps.push(index.champions[p]);
      champSet.add(p);
    }
  }

  // Deterministic Role-Sector Radial Layout (5 clean role clusters around the circle!)
  const roleAngles: Record<RoleKey, number> = {
    TOP: -Math.PI * 0.72,
    JGL: -Math.PI * 0.32,
    MID: Math.PI * 0.08,
    BOT: Math.PI * 0.48,
    SUP: Math.PI * 0.88,
  };
  const roleBuckets: Record<RoleKey, typeof topChamps> = {
    TOP: [],
    JGL: [],
    MID: [],
    BOT: [],
    SUP: [],
  };
  for (const c of topChamps) {
    roleBuckets[c.primaryRole].push(c);
  }

  const nodeMap = new Map<string, MetaGraphNode>();
  for (const role of Object.keys(roleBuckets) as RoleKey[]) {
    const list = roleBuckets[role];
    const baseAng = roleAngles[role];
    list.forEach((c, idx) => {
      const ring = idx < 3 ? 0.27 : 0.41;
      const spread = list.length > 1 ? ((idx % 4) - 1.5) * 0.22 : 0;
      const ang = baseAng + spread;
      const status: MetaGraphNode["status"] = blueSet.has(c.name)
        ? "blue_pick"
        : redSet.has(c.name)
        ? "red_pick"
        : burnedSet.has(c.name)
        ? "burned"
        : bannedSet.has(c.name)
        ? "banned"
        : "available";

      nodeMap.set(c.name, {
        id: c.name,
        role: c.primaryRole,
        presence: c.presence,
        winRate: c.shrunkWinRate,
        x: 0.5 + Math.cos(ang) * ring,
        y: 0.5 + Math.sin(ang) * ring,
        degree: 0,
        hubCentrality: 0,
        status,
      });
    });
  }

  const edges: MetaGraphEdge[] = [];
  const seenPairs = new Set<string>();

  // Extract REAL GRID Synergy edges from index.synergies (PairStat[])!
  for (const entry of index.synergies || []) {
    const { a, b } = entry;
    if (!nodeMap.has(a) || !nodeMap.has(b)) continue;
    if (entry.n < 4) continue;
    const pk = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (seenPairs.has(pk)) continue;
    seenPairs.add(pk);

    const w = Math.max(0.15, Math.min(1, entry.n / 28 + Math.max(0, entry.shrunkWr - 0.5)));
    edges.push({ source: a, target: b, kind: "synergy", weight: Number(w.toFixed(3)) });
  }

  // Extract REAL GRID Counter edges from index.counters (PairStat[])!
  for (const entry of index.counters || []) {
    const { a, b } = entry;
    if (!nodeMap.has(a) || !nodeMap.has(b)) continue;
    if (entry.n < 4 || Math.abs(entry.shrunkWr - 0.5) < 0.04) continue;
    const pk = `c:${a}|${b}`;
    if (seenPairs.has(pk)) continue;
    seenPairs.add(pk);

    const w = Math.max(0.2, Math.min(1, Math.abs(entry.shrunkWr - 0.5) * 4.2));
    edges.push({ source: a, target: b, kind: "counter", weight: Number(w.toFixed(3)) });
  }

  // Sort strongest edges first and cap at 48 crisp visual links
  edges.sort((a, b) => b.weight - a.weight);
  const topEdges = edges.slice(0, 48);

  // Compute Weighted Hub Centrality & Network Integrity
  let totalWeight = 0;
  let aliveWeight = 0;
  for (const e of topEdges) {
    const na = nodeMap.get(e.source)!;
    const nb = nodeMap.get(e.target)!;
    na.degree += 1;
    nb.degree += 1;
    na.hubCentrality += e.weight * (1 + nb.presence);
    nb.hubCentrality += e.weight * (1 + na.presence);
    totalWeight += e.weight;
    if (na.status !== "burned" && na.status !== "banned" && nb.status !== "burned" && nb.status !== "banned") {
      aliveWeight += e.weight;
    }
  }

  const nodes = Array.from(nodeMap.values()).map((n) => ({
    ...n,
    hubCentrality: Number(n.hubCentrality.toFixed(2)),
  }));

  const availKeystones = nodes
    .filter((n) => n.status === "available")
    .sort((a, b) => b.hubCentrality - a.hubCentrality);

  const topKeystoneTarget = availKeystones[0]
    ? {
        champion: availKeystones[0].id,
        role: availKeystones[0].role,
        centralityScore: availKeystones[0].hubCentrality,
      }
    : null;

  const networkIntegrityPct =
    totalWeight > 0 ? Math.round((aliveWeight / totalWeight) * 100) : 100;

  return {
    nodes,
    edges: topEdges,
    networkIntegrityPct,
    topKeystoneTarget,
  };
}
