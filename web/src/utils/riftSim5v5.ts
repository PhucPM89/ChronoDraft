import { ROLES, type ChronoDraftIndex, type RoleKey, type TeamLoLDossier } from "../types";
import { evaluateCompPhysics } from "./compPhysics";

export interface RiftSimActor {
  id: string;
  side: "blue" | "red";
  role: RoleKey;
  champion: string;
  playerName: string;
  /** Waypoints [minute, worldX, worldY] on official Summoner's Rift (0..14870) */
  path: Array<[number, number, number]>;
}

export interface RiftSimEvent {
  minute: number;
  x: number;
  y: number;
  side: "blue" | "red";
  kind: "gank" | "grubs" | "dragon" | "baron" | "teamfight";
  text: string;
}

export interface Rift5v5SimResult {
  actors: RiftSimActor[];
  events: RiftSimEvent[];
  goldDiffByMin: Array<{ minute: number; blueGoldDiffK: number }>;
  winner: "blue" | "red";
  finalHeadline: string;
}

const LANE_ANCHORS: Record<RoleKey, { blue: [number, number]; red: [number, number] }> = {
  TOP: { blue: [2400, 11400], red: [3600, 12600] },
  JGL: { blue: [4100, 7400], red: [10600, 7600] },
  MID: { blue: [6800, 6800], red: [8000, 8000] },
  BOT: { blue: [11500, 2200], red: [12700, 3400] },
  SUP: { blue: [11000, 2600], red: [12200, 3900] },
};

const VOIDGRUBS: [number, number] = [5007, 10471];
const DRAGON_PIT: [number, number] = [9866, 4414];
const BARON_PIT: [number, number] = [5007, 10471];
const BLUE_NEXUS: [number, number] = [1450, 1450];
const RED_NEXUS: [number, number] = [13400, 13400];

/**
 * LIVE 60FPS 0:00 -> 30:00 SUMMONER'S RIFT 5v5 MACRO & BARON TEAMFIGHT SIMULATOR (ChronoDraft v8)
 *
 * Uses the EXACT 10 drafted champions (or team's top GRID comfort picks if still open),
 * driven by real GRID Comp Power-Spike curves & team macro telemetry (topPathShare, dragons, grubs)!
 */
export function buildRift5v5Simulation(
  index: ChronoDraftIndex,
  blueTeam: TeamLoLDossier,
  redTeam: TeamLoLDossier,
  blueAssignment: Partial<Record<RoleKey, string>>,
  redAssignment: Partial<Record<RoleKey, string>>
): Rift5v5SimResult {
  const resolveChamp = (sideAssign: Partial<Record<RoleKey, string>>, team: TeamLoLDossier, role: RoleKey): string =>
    sideAssign[role] || team.roster[role]?.pool[0]?.champion || "Azir";

  const blueChamps = ROLES.map((r) => resolveChamp(blueAssignment, blueTeam, r));
  const redChamps = ROLES.map((r) => resolveChamp(redAssignment, redTeam, r));

  const phys = evaluateCompPhysics(index, blueTeam, redTeam, blueChamps, redChamps, 1, 0);
  const earlyEdge = phys.curve[1].bluePower - phys.curve[1].redPower;
  const midEdge = phys.curve[3].bluePower - phys.curve[3].redPower;
  const lateEdge = phys.curve[6].bluePower - phys.curve[6].redPower;

  const blueWinsEarly = earlyEdge >= 0;
  const blueWinsMid = midEdge >= 0;
  const blueWinsLate = lateEdge >= 0;
  const winner: "blue" | "red" = blueWinsLate || (blueWinsEarly && blueWinsMid) ? "blue" : "red";

  const blueFavorsTop = blueTeam.macro.topPathShare >= 0.5;
  const gankSpot: [number, number] = blueFavorsTop ? [3000, 12000] : [12100, 2800];

  const events: RiftSimEvent[] = [
    {
      minute: 4.5,
      x: gankSpot[0],
      y: gankSpot[1],
      side: blueWinsEarly ? "blue" : "red",
      kind: "gank",
      text: `${blueWinsEarly ? blueTeam.roster.JGL?.name || "Blue JGL" : redTeam.roster.JGL?.name || "Red JGL"} Lv3 ${blueFavorsTop ? "Top" : "Bot"} Gank → First Blood`,
    },
    {
      minute: 8.5,
      x: VOIDGRUBS[0],
      y: VOIDGRUBS[1],
      side: blueTeam.macro.avgGrubsPerGame >= redTeam.macro.avgGrubsPerGame ? "blue" : "red",
      kind: "grubs",
      text: `${blueTeam.macro.avgGrubsPerGame >= redTeam.macro.avgGrubsPerGame ? blueTeam.name : redTeam.name} secures 3× Voidgrubs`,
    },
    {
      minute: 14.5,
      x: DRAGON_PIT[0],
      y: DRAGON_PIT[1],
      side: blueWinsMid ? "blue" : "red",
      kind: "dragon",
      text: `${blueWinsMid ? blueTeam.name : redTeam.name} wins 5v5 Dragon Pit skirmish (3-for-1)`,
    },
    {
      minute: 23.0,
      x: BARON_PIT[0],
      y: BARON_PIT[1],
      side: winner,
      kind: "baron",
      text: `${winner === "blue" ? blueTeam.name : redTeam.name} ACES 5v5 BARON NASHOR TEAMFIGHT!`,
    },
  ];

  const actors: RiftSimActor[] = [];
  const addSide = (side: "blue" | "red", team: TeamLoLDossier, champs: string[]) => {
    const nexus = side === "blue" ? BLUE_NEXUS : RED_NEXUS;
    const enemyNexus = side === "blue" ? RED_NEXUS : BLUE_NEXUS;
    const sign = side === "blue" ? -1 : 1;

    ROLES.forEach((role, idx) => {
      const home = LANE_ANCHORS[role][side];
      const offsetX = (idx - 2) * 340 + sign * 280;
      const offsetY = ((idx % 2) - 0.5) * 360 + sign * 220;
      const path: Array<[number, number, number]> = [
        [0, nexus[0] + idx * 140, nexus[1] + idx * 140],
        [2.5, home[0], home[1]],
        [
          5.0,
          role === "JGL" ? gankSpot[0] + sign * 240 : home[0] + sign * -220,
          role === "JGL" ? gankSpot[1] + sign * 240 : home[1] + sign * -220,
        ],
        [
          8.5,
          role === "TOP" || role === "JGL" || role === "MID"
            ? VOIDGRUBS[0] + offsetX
            : home[0],
          role === "TOP" || role === "JGL" || role === "MID"
            ? VOIDGRUBS[1] + offsetY
            : home[1],
        ],
        [14.5, DRAGON_PIT[0] + offsetX * 1.15, DRAGON_PIT[1] + offsetY * 1.15],
        [19.0, 7400 + offsetX * 1.4, 7400 + offsetY * 1.4],
        [23.0, BARON_PIT[0] + offsetX * 1.25, BARON_PIT[1] + offsetY * 1.25],
        [
          28.5,
          winner === side ? enemyNexus[0] - sign * 700 + offsetX * 0.5 : nexus[0] + offsetX * 0.6,
          winner === side ? enemyNexus[1] - sign * 700 + offsetY * 0.5 : nexus[1] + offsetY * 0.6,
        ],
      ];

      actors.push({
        id: `${side}-${role}`,
        side,
        role,
        champion: champs[idx],
        playerName: team.roster[role]?.name || role,
        path,
      });
    });
  };

  addSide("blue", blueTeam, blueChamps);
  addSide("red", redTeam, redChamps);

  const goldDiffByMin = phys.curve.map((pt, idx) => {
    const scale = (idx + 1) * 0.16;
    const diff = Number(((pt.bluePower - pt.redPower) * scale).toFixed(1));
    return { minute: pt.minute, blueGoldDiffK: diff };
  });

  return {
    actors,
    events,
    goldDiffByMin,
    winner,
    finalHeadline: `${winner === "blue" ? blueTeam.name : redTeam.name} closes @ 28:30 via Baron Nashor Teamfight!`,
  };
}

export function interpolateRiftPos(
  path: Array<[number, number, number]>,
  minute: number
): [number, number] {
  if (path.length === 0) return [7400, 7400];
  if (minute <= path[0][0]) return [path[0][1], path[0][2]];
  for (let i = 1; i < path.length; i++) {
    if (path[i][0] >= minute) {
      const [t0, x0, y0] = path[i - 1];
      const [t1, x1, y1] = path[i];
      const f = Math.max(0, Math.min(1, (minute - t0) / Math.max(1e-3, t1 - t0)));
      return [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f];
    }
  }
  const last = path[path.length - 1];
  return [last[1], last[2]];
}
