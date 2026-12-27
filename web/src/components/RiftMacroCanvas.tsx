import React, { useEffect, useRef } from "react";
import type { TeamLoLDossier } from "../types";

interface Props {
  blueTeam: TeamLoLDossier;
  redTeam: TeamLoLDossier;
  focusTeam: "blue" | "red";
}

const RIFT_MAX = 14870;

/**
 * Summoner's Rift Official Coordinate Space (0..14870) Macro Telemetry Canvas:
 * Renders real GRID 0-15m Early Kill/Gank Vectors, Lv3 Jungle Clear Bias (Top vs Bot Scuttle),
 * Baron/Voidgrub Pit (5007, 10471) & Dragon Pit (9866, 4414) Priority DNA.
 */
export const RiftMacroCanvas: React.FC<Props> = ({ blueTeam, redTeam, focusTeam }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 520;
    const H = 520;
    const toPx = (wx: number, wy: number): [number, number] => [
      24 + (wx / RIFT_MAX) * (W - 48),
      H - 24 - (wy / RIFT_MAX) * (H - 48),
    ];

    ctx.fillStyle = "#060b16";
    ctx.fillRect(0, 0, W, H);

    // Subtle tactical grid
    ctx.strokeStyle = "rgba(56, 189, 248, 0.08)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 8; i++) {
      const p = 24 + (i / 8) * (W - 48);
      ctx.beginPath(); ctx.moveTo(p, 24); ctx.lineTo(p, H - 24); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(24, p); ctx.lineTo(W - 24, p); ctx.stroke();
    }

    // Outer Rift Wall Frame
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, W - 48, H - 48);

    // Three Lanes (Top, Mid, Bot)
    ctx.save();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    ctx.lineWidth = 16;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // Top lane
    const [bNx, bNy] = toPx(1200, 1200);
    const [tCx, tCy] = toPx(1600, 13200);
    const [rNx, rNy] = toPx(13600, 13600);
    const [bCx, bCy] = toPx(13200, 1600);
    ctx.beginPath(); ctx.moveTo(bNx, bNy); ctx.lineTo(tCx, tCy); ctx.lineTo(rNx, rNy); ctx.stroke();
    // Bot lane
    ctx.beginPath(); ctx.moveTo(bNx, bNy); ctx.lineTo(bCx, bCy); ctx.lineTo(rNx, rNy); ctx.stroke();
    // Mid lane
    ctx.beginPath(); ctx.moveTo(bNx, bNy); ctx.lineTo(rNx, rNy); ctx.stroke();

    // River (Top-Left to Bot-Right)
    ctx.strokeStyle = "rgba(14, 165, 233, 0.18)";
    ctx.lineWidth = 22;
    const [riv1x, riv1y] = toPx(3200, 11800);
    const [riv2x, riv2y] = toPx(11800, 3200);
    ctx.beginPath(); ctx.moveTo(riv1x, riv1y); ctx.lineTo(riv2x, riv2y); ctx.stroke();
    ctx.restore();

    // Nexus Bases
    const drawBase = (wx: number, wy: number, col: string, lbl: string) => {
      const [x, y] = toPx(wx, wy);
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.font = "800 9px 'JetBrains Mono', monospace";
      ctx.fillStyle = "#f8fafc";
      ctx.textAlign = "center";
      ctx.fillText(lbl, x, y + 26);
      ctx.restore();
    };
    drawBase(1200, 1200, "rgba(56, 189, 248, 0.35)", "BLUE");
    drawBase(13600, 13600, "rgba(244, 63, 94, 0.35)", "RED");

    // Objective Pits: Voidgrubs/Herald (5007, 10471) & Dragon (9866, 4414)
    const team = focusTeam === "blue" ? blueTeam : redTeam;
    const accent = focusTeam === "blue" ? "#38bdf8" : "#fb7185";
    const drawPit = (wx: number, wy: number, col: string, title: string, stat: string) => {
      const [x, y] = toPx(wx, wy);
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, 18, 0, Math.PI * 2);
      ctx.fillStyle = `${col}26`;
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.font = "800 9.5px 'JetBrains Mono', monospace";
      ctx.fillStyle = col;
      ctx.textAlign = "center";
      ctx.fillText(title, x, y - 24);
      ctx.fillStyle = "#e2e8f0";
      ctx.fillText(stat, x, y + 4);
      ctx.restore();
    };
    drawPit(5007, 10471, "#a78bfa", "GRUBS / HERALD", `${team.macro.avgGrubsPerGame}/g`);
    drawPit(9866, 4414, "#fbbf24", "DRAGON PIT", `${team.macro.avgDragonsPerGame}/g`);

    // Real GRID 0-15m Early Kill / Gank Heat Cloud!
    for (const [kx, ky] of team.macro.earlyKills) {
      const [px, py] = toPx(kx, ky);
      const grad = ctx.createRadialGradient(px, py, 1, px, py, 16);
      grad.addColorStop(0, focusTeam === "blue" ? "rgba(56, 189, 248, 0.45)" : "rgba(244, 63, 94, 0.45)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(px, py, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lv3 Jungle Clear Pathing Bias Arrows (Top-Side Scuttle vs Bot-Side Scuttle!)
    const jgOrigin = focusTeam === "blue" ? toPx(3600, 3600) : toPx(11200, 11200);
    const topScuttle = toPx(4400, 9600);
    const botScuttle = toPx(10500, 5200);

    const drawPathArrow = (from: [number, number], to: [number, number], share: number, label: string) => {
      ctx.save();
      ctx.strokeStyle = share >= 0.5 ? "#34d399" : "rgba(148, 163, 184, 0.45)";
      ctx.lineWidth = 1.5 + share * 4.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(from[0], from[1]);
      ctx.lineTo(to[0], to[1]);
      ctx.stroke();
      ctx.setLineDash([]);
      const mx = (from[0] + to[0]) / 2;
      const my = (from[1] + to[1]) / 2;
      ctx.font = "800 10px 'JetBrains Mono', monospace";
      const txt = `${label} ${Math.round(share * 100)}%`;
      const tw = ctx.measureText(txt).width + 10;
      ctx.fillStyle = "rgba(6, 11, 22, 0.9)";
      ctx.fillRect(mx - tw / 2, my - 8, tw, 16);
      ctx.fillStyle = share >= 0.5 ? "#6ee7b7" : "#cbd5e1";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(txt, mx, my);
      ctx.restore();
    };
    drawPathArrow(jgOrigin, topScuttle, team.macro.topPathShare, "TOP CLEAR");
    drawPathArrow(jgOrigin, botScuttle, team.macro.botPathShare, "BOT CLEAR");
  }, [blueTeam, redTeam, focusTeam]);

  return (
    <canvas
      ref={canvasRef}
      width={520}
      height={520}
      className="w-full max-w-[460px] mx-auto aspect-square rounded-xl border border-slate-800 bg-[#060b16] shadow-2xl"
    />
  );
};
