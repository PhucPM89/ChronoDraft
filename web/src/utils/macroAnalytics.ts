import type { TeamLoLDossier } from "../types";

export type MacroPhaseId = "all" | "invade" | "clear" | "grubs" | "herald";
export type SideFilter = "all" | "blue" | "red";

export interface MacroPhaseWindow {
  id: MacroPhaseId;
  label: string;
  minStart: number;
  minEnd: number;
}

export const MACRO_PHASES: MacroPhaseWindow[] = [
  { id: "all", label: "All 0–15m", minStart: 0, minEnd: 15 },
  { id: "invade", label: "0–3m Invade", minStart: 0, minEnd: 3 },
  { id: "clear", label: "3–6m 1st Clear", minStart: 3, minEnd: 6 },
  { id: "grubs", label: "6–10m Grubs/Drake", minStart: 6, minEnd: 10 },
  { id: "herald", label: "10–15m Tower", minStart: 10, minEnd: 15 },
];

export interface RiftZoneHotspot {
  zone: string;
  count: number;
  total: number;
  sharePct: number;
  cx: number;
  cy: number;
  avgMin: number;
}

export interface MacroHotspotReport {
  kills: [number, number, number, number][];
  totalKills: number;
  lowSample: boolean;
  hotspots: RiftZoneHotspot[];
}

export interface HeadToHeadMacroRow {
  metric: string;
  blueVal: string;
  redVal: string;
  blueSub: string;
  redSub: string;
  edge: "blue" | "red" | "even";
}

export interface MacroCounterCall {
  headline: string;
  evidence: string;
  confidence: "HIGH" | "MODERATE" | "LOW SAMPLE";
}

const RIFT_MAX = 14870;

/**
 * Classifies a real GRID Summoner's Rift (x, y) coordinate (0..14870) into a canonical coaching macro zone.
 */
export function classifyRiftZone(x: number, y: number): string {
  const nx = Math.max(0, Math.min(1, x / RIFT_MAX));
  const ny = Math.max(0, Math.min(1, y / RIFT_MAX));

  // Top lane corridor (left edge or upper edge)
  if ((nx < 0.22 && ny > 0.30) || (ny > 0.78 && nx < 0.72)) return "Top Lane";
  // Bot lane corridor (bottom edge or right edge)
  if ((ny < 0.22 && nx > 0.28) || (nx > 0.78 && ny < 0.70)) return "Bot Lane";
  // Top River & Voidgrub/Baron Pit
  if (Math.hypot(nx - 0.34, ny - 0.70) < 0.16) return "Top River / Grub Pit";
  // Bot River & Dragon Pit
  if (Math.hypot(nx - 0.66, ny - 0.30) < 0.16) return "Bot River / Drake Pit";
  // Mid lane diagonal band
  if (Math.abs(nx - ny) < 0.12 && nx > 0.20 && nx < 0.80) return "Mid Lane";
  // Upper-left vs lower-right jungle quadrants
  if (ny > nx) return "Top-Side Jungle";
  return "Bot-Side Jungle";
}

/**
 * Computes real 0-15m spatial kill density hotspots strictly from GRID earlyKills telemetry.
 * Flags lowSample=true when fewer than 8 real events exist in the selected filter (honest abstention).
 */
export function computeMacroHotspots(
  team: TeamLoLDossier,
  minStart: number,
  minEnd: number,
  sideFilter: SideFilter = "all"
): MacroHotspotReport {
  const filtered = team.macro.earlyKills.filter(([, , sideFlag, minute]) => {
    if (minute < minStart || minute > minEnd) return false;
    if (sideFilter === "blue" && sideFlag !== 1) return false;
    if (sideFilter === "red" && sideFlag !== 0) return false;
    return true;
  });

  const byZone = new Map<
    string,
    { count: number; sumX: number; sumY: number; sumMin: number }
  >();
  for (const [x, y, , minute] of filtered) {
    const z = classifyRiftZone(x, y);
    const cur = byZone.get(z) ?? { count: 0, sumX: 0, sumY: 0, sumMin: 0 };
    cur.count += 1;
    cur.sumX += x;
    cur.sumY += y;
    cur.sumMin += minute;
    byZone.set(z, cur);
  }

  const total = filtered.length;
  const hotspots: RiftZoneHotspot[] = Array.from(byZone.entries())
    .map(([zone, agg]) => ({
      zone,
      count: agg.count,
      total,
      sharePct: total > 0 ? Math.round((agg.count / total) * 1000) / 10 : 0,
      cx: agg.sumX / agg.count,
      cy: agg.sumY / agg.count,
      avgMin: Math.round((agg.sumMin / agg.count) * 10) / 10,
    }))
    .sort((a, b) => b.count - a.count);

  return {
    kills: filtered,
    totalKills: total,
    lowSample: total < 8,
    hotspots,
  };
}

/**
 * Builds an evidence-backed Head-to-Head 0-15m Macro comparison table with exact k/n sample sizes.
 */
export function computeHeadToHeadMacro(
  blueTeam: TeamLoLDossier,
  redTeam: TeamLoLDossier
): { rows: HeadToHeadMacroRow[]; calls: MacroCounterCall[] } {
  const bm = blueTeam.macro;
  const rm = redTeam.macro;
  const bg = Math.max(1, blueTeam.games);
  const rg = Math.max(1, redTeam.games);

  const cmp = (a: number, b: number, eps = 0.03): "blue" | "red" | "even" =>
    a - b > eps ? "blue" : b - a > eps ? "red" : "even";

  const rows: HeadToHeadMacroRow[] = [
    {
      metric: "First Blood %",
      blueVal: `${Math.round(bm.firstBloodRate * 100)}%`,
      redVal: `${Math.round(rm.firstBloodRate * 100)}%`,
      blueSub: `${Math.round(bm.firstBloodRate * bg)}/${bg}g`,
      redSub: `${Math.round(rm.firstBloodRate * rg)}/${rg}g`,
      edge: cmp(bm.firstBloodRate, rm.firstBloodRate, 0.04),
    },
    {
      metric: "First Tower %",
      blueVal: `${Math.round(bm.firstTowerRate * 100)}%`,
      redVal: `${Math.round(rm.firstTowerRate * 100)}%`,
      blueSub: `${Math.round(bm.firstTowerRate * bg)}/${bg}g`,
      redSub: `${Math.round(rm.firstTowerRate * rg)}/${rg}g`,
      edge: cmp(bm.firstTowerRate, rm.firstTowerRate, 0.04),
    },
    {
      metric: "Voidgrubs / Game",
      blueVal: `${bm.avgGrubsPerGame.toFixed(2)}`,
      redVal: `${rm.avgGrubsPerGame.toFixed(2)}`,
      blueSub: `${Math.round(bm.grubWinRate * 100)}% WR w/ grubs`,
      redSub: `${Math.round(rm.grubWinRate * 100)}% WR w/ grubs`,
      edge: cmp(bm.avgGrubsPerGame, rm.avgGrubsPerGame, 0.15),
    },
    {
      metric: "Dragons / Game",
      blueVal: `${bm.avgDragonsPerGame.toFixed(2)}`,
      redVal: `${rm.avgDragonsPerGame.toFixed(2)}`,
      blueSub: `Herald ${Math.round(bm.heraldRate * 100)}%`,
      redSub: `Herald ${Math.round(rm.heraldRate * 100)}%`,
      edge: cmp(bm.avgDragonsPerGame, rm.avgDragonsPerGame, 0.15),
    },
    {
      metric: "Early Path Bias",
      blueVal:
        bm.topPathShare >= bm.botPathShare
          ? `TOP ${Math.round(bm.topPathShare * 100)}%`
          : `BOT ${Math.round(bm.botPathShare * 100)}%`,
      redVal:
        rm.topPathShare >= rm.botPathShare
          ? `TOP ${Math.round(rm.topPathShare * 100)}%`
          : `BOT ${Math.round(rm.botPathShare * 100)}%`,
      blueSub: `n=${bg} games`,
      redSub: `n=${rg} games`,
      edge: "even",
    },
  ];

  if (bm.vision && rm.vision) {
    rows.push({
      metric: "Control Wards / Game",
      blueVal: `${bm.vision.controlWardsPerGame.toFixed(1)}`,
      redVal: `${rm.vision.controlWardsPerGame.toFixed(1)}`,
      blueSub: `Oracle ${bm.vision.oracleLensPerGame.toFixed(1)}/g`,
      redSub: `Oracle ${rm.vision.oracleLensPerGame.toFixed(1)}/g`,
      edge: cmp(bm.vision.controlWardsPerGame, rm.vision.controlWardsPerGame, 1.5),
    });
  }
  if (bm.scuttler && rm.scuttler) {
    rows.push({
      metric: "3:30 Scuttler Bias",
      blueVal:
        bm.scuttler.topShare >= bm.scuttler.botShare
          ? `TOP ${Math.round(bm.scuttler.topShare * 100)}%`
          : `BOT ${Math.round(bm.scuttler.botShare * 100)}%`,
      redVal:
        rm.scuttler.topShare >= rm.scuttler.botShare
          ? `TOP ${Math.round(rm.scuttler.topShare * 100)}%`
          : `BOT ${Math.round(rm.scuttler.botShare * 100)}%`,
      blueSub: `${bm.scuttler.avgPerGame.toFixed(2)} crabs/g`,
      redSub: `${rm.scuttler.avgPerGame.toFixed(2)} crabs/g`,
      edge: cmp(bm.scuttler.avgPerGame, rm.scuttler.avgPerGame, 0.2),
    });
  }
  if (bm.plates && rm.plates) {
    rows.push({
      metric: "Early Plates / Game",
      blueVal: `${bm.plates.totalPerGame.toFixed(2)}`,
      redVal: `${rm.plates.totalPerGame.toFixed(2)}`,
      blueSub: `T ${bm.plates.topPerGame.toFixed(1)} · M ${bm.plates.midPerGame.toFixed(1)} · B ${bm.plates.botPerGame.toFixed(1)}`,
      redSub: `T ${rm.plates.topPerGame.toFixed(1)} · M ${rm.plates.midPerGame.toFixed(1)} · B ${rm.plates.botPerGame.toFixed(1)}`,
      edge: cmp(bm.plates.totalPerGame, rm.plates.totalPerGame, 0.3),
    });
  }

  // Actionable coach calls grounded strictly in real GRID telemetry of Red opponent
  const calls: MacroCounterCall[] = [];
  const redReport = computeMacroHotspots(redTeam, 0, 15, "all");
  const topSpot = redReport.hotspots[0];
  if (topSpot) {
    calls.push({
      headline: `Ward & Counter ${redTeam.name}'s #1 Early Kill Zone: ${topSpot.zone}`,
      evidence: `${topSpot.count}/${topSpot.total} real 0–15m kills (${topSpot.sharePct}%) · avg timestamp ${topSpot.avgMin}m across ${rg} GRID games.`,
      confidence: redReport.lowSample ? "LOW SAMPLE" : topSpot.count >= 20 ? "HIGH" : "MODERATE",
    });
  }

  if (rm.avgGrubsPerGame >= 1.75 || rm.topPathShare >= 0.54) {
    calls.push({
      headline: `Prep 5:30 Top River Vision — ${redTeam.name} Heavy Voidgrub / Top-Side Priority`,
      evidence: `${rm.avgGrubsPerGame.toFixed(2)} Grubs/g (${Math.round(rm.grubWinRate * 100)}% win conversion) & ${Math.round(rm.topPathShare * 100)}% Top-side pathing (n=${rg}g).`,
      confidence: rg >= 20 ? "HIGH" : rg >= 8 ? "MODERATE" : "LOW SAMPLE",
    });
  } else if (rm.avgDragonsPerGame >= 2.25 || rm.botPathShare >= 0.54) {
    calls.push({
      headline: `Contest Bot River Early — ${redTeam.name} Stacks Bot Path & Early Dragons`,
      evidence: `${rm.avgDragonsPerGame.toFixed(2)} Dragons/g & ${Math.round(rm.botPathShare * 100)}% Bot-side early pathing across ${rg} GRID games.`,
      confidence: rg >= 20 ? "HIGH" : rg >= 8 ? "MODERATE" : "LOW SAMPLE",
    });
  } else {
    calls.push({
      headline: `Balanced Split-Map Opponent — Punish ${redTeam.name}'s ${rm.firstTowerRate < 0.48 ? "Weak First Tower Setup" : "Early Tempo"}`,
      evidence: `First Blood ${Math.round(rm.firstBloodRate * 100)}% · First Tower ${Math.round(rm.firstTowerRate * 100)}% · Grubs ${rm.avgGrubsPerGame.toFixed(2)}/g (n=${rg}g).`,
      confidence: rg >= 20 ? "HIGH" : "MODERATE",
    });
  }

  return { rows, calls };
}
