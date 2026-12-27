import { ROLES, type RoleKey, type TeamLoLDossier } from "../types";
import type { CompPhysicsReport } from "./compPhysics";
import type { ExactEntropyReport } from "./extinctionSim";

/**
 * Generates and downloads a 1600x900 Broadcast-Grade Worlds Draft Scout Card (.PNG)
 * directly client-side via Canvas2D — zero backend needed, ready for Discord/broadcast/coaching rooms!
 */
export function exportWorldsBroadcastCardPng(params: {
  blueTeam: TeamLoLDossier;
  redTeam: TeamLoLDossier;
  blueScore: number;
  redScore: number;
  gameNumber: number;
  blueAssignment: Partial<Record<RoleKey, string>>;
  redAssignment: Partial<Record<RoleKey, string>>;
  blueBans: string[];
  redBans: string[];
  burnedCount: number;
  bo5BlueProb: number;
  compPhysics: CompPhysicsReport | null;
  entropy?: ExactEntropyReport | null;
}): string {
  const W = 1600;
  const H = 900;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  // Obsidian Worlds Broadcast backdrop
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#090B10");
  bg.addColorStop(0.5, "#0F131E");
  bg.addColorStop(1, "#090B10");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle gold hairline architectural frame
  ctx.strokeStyle = "rgba(200, 170, 110, 0.35)";
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, W - 48, H - 48);

  // Header brand
  ctx.fillStyle = "#C8AA6E";
  ctx.font = "900 26px sans-serif";
  ctx.fillText("CHRONODRAFT // HARD FEARLESS BO5 BROADCAST REPORT", 56, 78);

  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = "700 18px monospace";
  ctx.textAlign = "right";
  ctx.fillText(
    `GAME ${params.gameNumber} OF 5  ·  ${params.burnedCount} FEARLESS BURNED  ·  1,697 GRID PRO GAMES`,
    W - 56,
    78
  );
  ctx.textAlign = "left";

  // Matchup Score Banner
  ctx.fillStyle = "#60A5FA";
  ctx.font = "900 58px sans-serif";
  ctx.fillText(params.blueTeam.name.toUpperCase(), 56, 175);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "900 68px monospace";
  ctx.textAlign = "center";
  ctx.fillText(`${params.blueScore}  –  ${params.redScore}`, W / 2, 178);

  ctx.fillStyle = "#FB7185";
  ctx.font = "900 58px sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(params.redTeam.name.toUpperCase(), W - 56, 175);
  ctx.textAlign = "left";

  // Bo5 Markov Win Probability Bar
  const barX = 56;
  const barY = 212;
  const barW = W - 112;
  const bluePct = Math.round(params.bo5BlueProb * 100);
  ctx.fillStyle = "#E11D48";
  ctx.fillRect(barX, barY, barW, 18);
  ctx.fillStyle = "#3B82F6";
  ctx.fillRect(barX, barY, Math.round(barW * params.bo5BlueProb), 18);

  ctx.fillStyle = "#F8FAFC";
  ctx.font = "700 18px monospace";
  ctx.fillText(`BLUE BO5 WIN PROB: ${bluePct}%`, barX, barY + 46);
  ctx.textAlign = "right";
  ctx.fillText(`RED BO5 WIN PROB: ${100 - bluePct}%`, W - 56, barY + 46);
  ctx.textAlign = "left";

  // 5v5 Roster Draft Table
  const startY = 300;
  ROLES.forEach((role, i) => {
    const y = startY + i * 74;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.035)" : "rgba(255,255,255,0.015)";
    ctx.fillRect(56, y, W - 112, 62);

    const bChamp = params.blueAssignment[role] || "OPEN";
    const rChamp = params.redAssignment[role] || "OPEN";
    const bPl = params.blueTeam.roster[role]?.name || role;
    const rPl = params.redTeam.roster[role]?.name || role;

    ctx.fillStyle = "#60A5FA";
    ctx.font = "800 24px sans-serif";
    ctx.fillText(`${bChamp.toUpperCase()}`, 80, y + 38);
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.font = "600 18px monospace";
    ctx.fillText(bPl, 340, y + 38);

    ctx.fillStyle = "#C8AA6E";
    ctx.font = "900 20px monospace";
    ctx.textAlign = "center";
    ctx.fillText(role, W / 2, y + 38);

    ctx.textAlign = "right";
    ctx.fillStyle = "#FB7185";
    ctx.font = "800 24px sans-serif";
    ctx.fillText(`${rChamp.toUpperCase()}`, W - 80, y + 38);
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.font = "600 18px monospace";
    ctx.fillText(rPl, W - 340, y + 38);
    ctx.textAlign = "left";
  });

  // Bans + Comp Physics Footer
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.font = "700 16px monospace";
  ctx.fillText(`BLUE BANS: ${params.blueBans.join(", ") || "—"}`, 56, 710);
  ctx.textAlign = "right";
  ctx.fillText(`RED BANS: ${params.redBans.join(", ") || "—"}`, W - 56, 710);
  ctx.textAlign = "left";

  if (params.compPhysics) {
    ctx.fillStyle = "rgba(200, 170, 110, 0.14)";
    ctx.fillRect(56, 742, W - 112, 82);
    ctx.strokeStyle = "#C8AA6E";
    ctx.lineWidth = 2;
    ctx.strokeRect(56, 742, W - 112, 82);
    ctx.fillStyle = "#FDE68A";
    ctx.font = "700 20px monospace";
    ctx.fillText(`WIN CONDITION: ${params.compPhysics.peakWindowText}`, 80, 778);
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.font = "600 16px monospace";
    const entLine = params.entropy
      ? `FLEX ENTROPY: Blue ${params.entropy.blueEntropyBits}b vs Red ${params.entropy.redEntropyBits}b (+${params.entropy.blindCounterRegretTaxPct}% blind counter tax)`
      : `ENGAGE ${params.compPhysics.blueAxes.engage}/${params.compPhysics.redAxes.engage} · SCALING ${params.compPhysics.blueAxes.scaling}/${params.compPhysics.redAxes.scaling} · FLEX ${params.compPhysics.blueAxes.flexDeception}/${params.compPhysics.redAxes.flexDeception}`;
    ctx.fillText(entLine, 80, 808);
  }

  const dataUrl = canvas.toDataURL("image/png");
  if (typeof document !== "undefined") {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `ChronoDraft_${params.blueTeam.name}_vs_${params.redTeam.name}_G${params.gameNumber}.png`.replace(/\s+/g, "_");
    a.click();
  }
  return dataUrl;
}
