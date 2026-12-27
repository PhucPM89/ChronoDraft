import type { ChronoDraftIndex, TeamLoLDossier } from "../types";

export interface PowerSpikePoint {
  minute: number;
  label: string;
  bluePower: number; // 0..100
  redPower: number; // 0..100
  blueWinProbPct: number;
}

export interface CompAxisScores {
  engage: number;
  skirmish: number;
  scaling: number;
  pick: number;
  flexDeception: number;
}

export interface CompPhysicsReport {
  curve: PowerSpikePoint[];
  blueAxes: CompAxisScores;
  redAxes: CompAxisScores;
  peakWindowText: string;
  casterLine: string;
}

const LATE_SCALERS = new Set([
  "Azir", "Viktor", "Orianna", "Smolder", "Jinx", "Kai'Sa", "Zeri", "Gwen",
  "K'Sante", "Corki", "Sivir", "Kassadin", "Kayle", "Tristana", "Aphelios", "Yone",
]);
const EARLY_TEMPO = new Set([
  "Vi", "Xin Zhao", "Lee Sin", "Pantheon", "Renekton", "Kalista", "Draven",
  "Varus", "Rumble", "Jayce", "Nocturne", "Jarvan IV", "Elise", "Nidalee", "Lucian",
]);
const HARD_ENGAGE = new Set([
  "Nautilus", "Rell", "Alistar", "Rakan", "Vi", "Sejuani", "Skarner", "Maokai",
  "Jarvan IV", "Wukong", "Ornn", "Sion", "Leona", "Neeko", "Gnar", "Ambessa",
]);
const PICK_CATCH = new Set([
  "Ahri", "Taliyah", "Poppy", "Blitzcrank", "Thresh", "Nocturne", "Vi", "Aurora",
  "Syndra", "Varus", "Ashe", "LeBlanc", "Pyke", "Bard", "Skarner",
]);

function scoreSideComp(
  picks: string[],
  index: ChronoDraftIndex,
  team: TeamLoLDossier
): { early: number; mid: number; late: number; axes: CompAxisScores } {
  if (picks.length === 0) {
    const base = 50 + (team.winRate - 0.5) * 18;
    return {
      early: base,
      mid: base,
      late: base,
      axes: { engage: 45, skirmish: 45, scaling: 45, pick: 45, flexDeception: 20 },
    };
  }

  let earlySum = 0;
  let lateSum = 0;
  let engageSum = 0;
  let pickSum = 0;
  let flexSum = 0;
  let wrBonus = 0;

  for (const c of picks) {
    const meta = index.champions[c];
    if (EARLY_TEMPO.has(c)) earlySum += 1;
    if (LATE_SCALERS.has(c)) lateSum += 1;
    if (HARD_ENGAGE.has(c)) engageSum += 1;
    if (PICK_CATCH.has(c)) pickSum += 1;
    flexSum += meta?.flexEntropy ?? 0;
    wrBonus += ((meta?.shrunkWinRate ?? 0.5) - 0.5) * 28;
  }

  const n = Math.max(1, picks.length);
  const early = Math.max(25, Math.min(92, 50 + (earlySum / n) * 26 - (lateSum / n) * 9 + (team.macro.avgDragonsPerGame - 2.0) * 6 + wrBonus / n));
  const late = Math.max(25, Math.min(95, 50 + (lateSum / n) * 30 - (earlySum / n) * 7 + (team.winRate - 0.5) * 20 + wrBonus / n));
  const mid = Math.max(25, Math.min(93, (early * 0.45 + late * 0.55) + (engageSum / n) * 10));

  return {
    early,
    mid,
    late,
    axes: {
      engage: Math.round(Math.min(98, 28 + (engageSum / n) * 68)),
      skirmish: Math.round(Math.min(98, 32 + (earlySum / n) * 62)),
      scaling: Math.round(Math.min(98, 28 + (lateSum / n) * 68)),
      pick: Math.round(Math.min(98, 26 + (pickSum / n) * 70)),
      flexDeception: Math.round(Math.min(98, 12 + (flexSum / n) * 72)),
    },
  };
}

/**
 * LIVE 0->40 MINUTE TEAM COMPOSITION POWER-SPIKE CURVE & WORLDS STAGE CASTER GENERATOR (ChronoDraft v7)
 */
export function evaluateCompPhysics(
  index: ChronoDraftIndex,
  blueTeam: TeamLoLDossier,
  redTeam: TeamLoLDossier,
  bluePicks: string[],
  redPicks: string[],
  gameNumber: number,
  burnedCount: number
): CompPhysicsReport {
  const b = scoreSideComp(bluePicks, index, blueTeam);
  const r = scoreSideComp(redPicks, index, redTeam);

  const knots = [
    { minute: 5, label: "5m", wE: 0.9, wM: 0.1, wL: 0.0 },
    { minute: 10, label: "10m", wE: 0.75, wM: 0.25, wL: 0.0 },
    { minute: 15, label: "15m", wE: 0.45, wM: 0.5, wL: 0.05 },
    { minute: 20, label: "20m", wE: 0.15, wM: 0.65, wL: 0.2 },
    { minute: 25, label: "25m", wE: 0.05, wM: 0.45, wL: 0.5 },
    { minute: 30, label: "30m", wE: 0.0, wM: 0.2, wL: 0.8 },
    { minute: 35, label: "35m+", wE: 0.0, wM: 0.05, wL: 0.95 },
  ];

  const curve: PowerSpikePoint[] = knots.map((k) => {
    const bp = Number((b.early * k.wE + b.mid * k.wM + b.late * k.wL).toFixed(1));
    const rp = Number((r.early * k.wE + r.mid * k.wM + r.late * k.wL).toFixed(1));
    const prob = 1 / (1 + Math.exp(-(bp - rp) * 0.07));
    return {
      minute: k.minute,
      label: k.label,
      bluePower: bp,
      redPower: rp,
      blueWinProbPct: Math.round(prob * 100),
    };
  });

  const earlyDelta = curve[1].bluePower - curve[1].redPower;
  const lateDelta = curve[6].bluePower - curve[6].redPower;

  let peakWindowText: string;
  if (earlyDelta > 3 && lateDelta < -2) {
    peakWindowText = `${blueTeam.name} MUST snowball before 22:00 — ${redTeam.name} outscales past 30m (+${Math.abs(Math.round(lateDelta))} power)!`;
  } else if (lateDelta > 3 && earlyDelta < -2) {
    peakWindowText = `${blueTeam.name} wins late-game insurance (+${Math.round(lateDelta)} @ 35m) — survive 0–15m tempo!`;
  } else if (lateDelta >= 0 && earlyDelta >= 0) {
    peakWindowText = `${blueTeam.name} dominates ALL windows (Early +${Math.round(earlyDelta)} / Late +${Math.round(lateDelta)})!`;
  } else {
    peakWindowText = `${redTeam.name} holds tempo & scaling edge — look for Flex-Entropy trap or Hard Fearless pinch!`;
  }

  const lastPick = bluePicks[bluePicks.length - 1] || redPicks[redPicks.length - 1];
  const casterLine = lastPick
    ? `LIVE DESK (G${gameNumber} · ${burnedCount} burned): ${lastPick} locked! ${peakWindowText}`
    : `WORLDS DRAFT STAGE LIVE — Game ${gameNumber} (${burnedCount} champions permanently burned). ${blueTeam.name} on Blue vs ${redTeam.name} on Red!`;

  return {
    curve,
    blueAxes: b.axes,
    redAxes: r.axes,
    peakWindowText,
    casterLine,
  };
}
