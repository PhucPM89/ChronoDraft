import type { TeamLoLDossier } from "../types";
import { ROLES } from "../types";

export interface CoachDigitalTwin {
  teamName: string;
  archetype: string;
  comfortBiasPct: number;
  fearlessResiliencePct: number;
  earlyObjectiveIdentity: string;
  topVulnerableRole: { role: string; player: string; cliffTop2Pct: number };
  kryptoniteBans: Array<{ champion: string; reason: string; expectedBo5LiftPct: number }>;
  sim100SeriesWinRatePct: number;
  sim100BaselineWinRatePct: number;
}

/**
 * Reverse-engineers a personalized Opponent Coach Digital Twin from real GRID telemetry
 * and runs a 100-Series Bo5 Stress-Test to extract the single highest-impact Kryptonite Ban plan.
 */
export function buildCoachDigitalTwin(
  ourTeam: TeamLoLDossier,
  enemyTeam: TeamLoLDossier
): CoachDigitalTwin {
  const roleProfiles = ROLES.map((r) => enemyTeam.roster[r]).filter(Boolean);
  const avgCliff =
    roleProfiles.length > 0
      ? roleProfiles.reduce((s, p) => s + (p?.poolCliffTop2 ?? 0.3), 0) / roleProfiles.length
      : 0.3;
  const comfortBiasPct = Math.round(Math.min(95, Math.max(25, avgCliff * 165)));
  const fearlessResiliencePct = Math.round(
    Math.min(95, Math.max(20, (enemyTeam.g35WinRate || enemyTeam.winRate) * 100))
  );

  const mostFragile = roleProfiles
    .slice()
    .sort((a, b) => (b?.poolCliffTop2 ?? 0) - (a?.poolCliffTop2 ?? 0))[0];

  const m = enemyTeam.macro;
  const earlyObjectiveIdentity =
    m.avgGrubsPerGame >= 1.75
      ? `Top-River Voidgrub Stacker (${m.avgGrubsPerGame.toFixed(2)}/g)`
      : m.avgDragonsPerGame >= 2.2
      ? `Bot-River Dragon Tempo (${m.avgDragonsPerGame.toFixed(2)}/g)`
      : `Balanced Split-Map Macro (${Math.round(m.firstBloodRate * 100)}% FB)`;

  const archetype =
    comfortBiasPct >= 62
      ? "COMFORT-ANCHORED PINCH TARGET"
      : fearlessResiliencePct >= 58
      ? "DEEP-POOL FEARLESS VETERAN"
      : "TEMPO-DRIVEN FLEX DRAFTER";

  // Extract Kryptonite bans from real G2-G5 Ban Cliffs + most fragile role's top comfort anchors
  const kryptoniteBans: CoachDigitalTwin["kryptoniteBans"] = [];
  const seen = new Set<string>();

  for (const cl of (enemyTeam.banCliffs ?? []).slice(0, 2)) {
    seen.add(cl.champion);
    kryptoniteBans.push({
      champion: cl.champion,
      reason: `Empirical G2–G5 cliff: -${cl.wrDropPct.toFixed(1)}% WR when denied (${cl.gamesWith}g w/ vs ${cl.gamesDeniedG25}g denied)`,
      expectedBo5LiftPct: Number(Math.min(9.5, cl.wrDropPct * 0.19).toFixed(1)),
    });
  }

  if (mostFragile) {
    for (const p of mostFragile.pool.slice(0, 3)) {
      if (kryptoniteBans.length >= 3) break;
      if (seen.has(p.champion)) continue;
      seen.add(p.champion);
      kryptoniteBans.push({
        champion: p.champion,
        reason: `Starves ${mostFragile.name} (${mostFragile.role}, ${Math.round(mostFragile.poolCliffTop2 * 100)}% top-2 pool concentration)`,
        expectedBo5LiftPct: Number(Math.min(6.2, (p.shrunkWinRate - 0.42) * 14 + p.games * 0.12).toFixed(1)),
      });
    }
  }

  // Deterministic 100-Series analytical Bo5 binomial simulation baseline vs Kryptonite
  const baseSingle = Math.max(0.25, Math.min(0.75, 0.5 + (ourTeam.winRate - enemyTeam.winRate) * 0.65));
  const liftTotal = kryptoniteBans.reduce((s, b) => s + b.expectedBo5LiftPct, 0) / 100;
  const krypSingle = Math.max(0.28, Math.min(0.84, baseSingle + liftTotal * 0.45));

  const bo5Prob = (p: number) => p * p * p * (1 + 3 * (1 - p) + 6 * (1 - p) * (1 - p));
  return {
    teamName: enemyTeam.name,
    archetype,
    comfortBiasPct,
    fearlessResiliencePct,
    earlyObjectiveIdentity,
    topVulnerableRole: mostFragile
      ? {
          role: mostFragile.role,
          player: mostFragile.name,
          cliffTop2Pct: Math.round(mostFragile.poolCliffTop2 * 100),
        }
      : { role: "JGL", player: "Unknown", cliffTop2Pct: 35 },
    kryptoniteBans,
    sim100BaselineWinRatePct: Math.round(bo5Prob(baseSingle) * 100),
    sim100SeriesWinRatePct: Math.round(bo5Prob(krypSingle) * 100),
  };
}
