import React, { useEffect, useRef, useState } from "react";
import type { TeamLoLDossier } from "../types";

interface Props {
  blueTeam: TeamLoLDossier;
  redTeam: TeamLoLDossier;
  focusTeam: "blue" | "red";
}

const RIFT_MAX = 14870;

/**
 * Official Summoner's Rift (map11.png, 0..14870) Macro Telemetry Canvas:
 * Renders real GRID 0-15m Early Kill/Gank Vectors, Lv3 Jungle Clear Bias (Top vs Bot Scuttle),
 * Voidgrub/Herald Pit (5007, 10471) & Dragon Pit (9866, 4414) directly on official Rift terrain.
 */
export const RiftMacroCanvas: React.FC<Props> = ({ blueTeam, redTeam, focusTeam }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mapImg, setMapImg] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = new Image();
    img.src = "./data/map11.png";
    img.onload = () => setMapImg(img);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 520;
    const H = 520;
    const pad = 12;
    const inner = W - pad * 2;
    const toPx = (wx: number, wy: number): [number, number] => [
      pad + (wx / RIFT_MAX) * inner,
      H - pad - (wy / RIFT_MAX) * inner,
    ];

    ctx.fillStyle = "#0B0D11";
    ctx.fillRect(0, 0, W, H);

    // Official Riot Summoner's Rift minimap backdrop (desaturated dark-editorial contrast)
    if (mapImg) {
      ctx.save();
      ctx.filter = "brightness(0.42) contrast(1.18) saturate(0.55)";
      ctx.drawImage(mapImg, pad, pad, inner, inner);
      ctx.restore();
    }

    // Crisp hairline border
    ctx.strokeStyle = "rgba(200, 170, 110, 0.28)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pad, pad, inner, inner);

    const team = focusTeam === "blue" ? blueTeam : redTeam;
    const accent = focusTeam === "blue" ? "#60A5FA" : "#F43F5E";
    const glowRgb = focusTeam === "blue" ? "59, 130, 246" : "225, 29, 72";

    // Real GRID 0-15m Early Kill / Gank Heat Cloud
    for (const [kx, ky] of team.macro.earlyKills) {
      const [px, py] = toPx(kx, ky);
      const grad = ctx.createRadialGradient(px, py, 1, px, py, 19);
      grad.addColorStop(0, `rgba(${glowRgb}, 0.52)`);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, 19, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(px, py, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lv3 Jungle Clear Pathing Bias Arrows (Top Scuttle vs Bot Scuttle)
    const jgOrigin = focusTeam === "blue" ? toPx(3400, 3400) : toPx(11400, 11400);
    const topScuttle = toPx(4400, 9600);
    const botScuttle = toPx(10500, 5200);

    const drawPathArrow = (from: [number, number], to: [number, number], share: number, label: string) => {
      ctx.save();
      const dominant = share >= 0.5;
      ctx.strokeStyle = dominant ? "#C8AA6E" : "rgba(226, 232, 240, 0.35)";
      ctx.lineWidth = dominant ? 3 : 1.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(from[0], from[1]);
      ctx.lineTo(to[0], to[1]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Arrowhead
      const ang = Math.atan2(to[1] - from[1], to[0] - from[0]);
      ctx.fillStyle = dominant ? "#C8AA6E" : "rgba(226, 232, 240, 0.45)";
      ctx.beginPath();
      ctx.moveTo(to[0], to[1]);
      ctx.lineTo(to[0] - 9 * Math.cos(ang - 0.4), to[1] - 9 * Math.sin(ang - 0.4));
      ctx.lineTo(to[0] - 9 * Math.cos(ang + 0.4), to[1] - 9 * Math.sin(ang + 0.4));
      ctx.closePath();
      ctx.fill();

      const mx = (from[0] + to[0]) / 2;
      const my = (from[1] + to[1]) / 2;
      ctx.font = "700 10px 'JetBrains Mono', monospace";
      const txt = `${label} ${Math.round(share * 100)}%`;
      const tw = ctx.measureText(txt).width + 12;
      ctx.fillStyle = "rgba(11, 13, 17, 0.92)";
      ctx.fillRect(mx - tw / 2, my - 9, tw, 18);
      ctx.strokeStyle = dominant ? "rgba(200, 170, 110, 0.65)" : "rgba(255,255,255,0.12)";
      ctx.lineWidth = 1;
      ctx.strokeRect(mx - tw / 2, my - 9, tw, 18);
      ctx.fillStyle = dominant ? "#F0E6D2" : "#94A3B8";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(txt, mx, my);
      ctx.restore();
    };

    drawPathArrow(jgOrigin, topScuttle, team.macro.topPathShare, "TOP CLEAR");
    drawPathArrow(jgOrigin, botScuttle, team.macro.botPathShare, "BOT CLEAR");

    // Objective Pits: Voidgrubs/Herald & Dragon
    const drawPit = (wx: number, wy: number, col: string, title: string, stat: string) => {
      const [x, y] = toPx(wx, wy);
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, 21, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(11, 13, 17, 0.82)";
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = "700 9px 'JetBrains Mono', monospace";
      ctx.fillStyle = col;
      ctx.textAlign = "center";
      ctx.fillText(title, x, y - 26);

      ctx.font = "700 11px 'JetBrains Mono', monospace";
      ctx.fillStyle = "#F8FAFC";
      ctx.textBaseline = "middle";
      ctx.fillText(stat, x, y);
      ctx.restore();
    };
    drawPit(5007, 10471, "#C084FC", "VOIDGRUBS", `${team.macro.avgGrubsPerGame}/g`);
    drawPit(9866, 4414, "#C8AA6E", "DRAGON PIT", `${team.macro.avgDragonsPerGame}/g`);
  }, [blueTeam, redTeam, focusTeam, mapImg]);

  return (
    <canvas
      ref={canvasRef}
      width={520}
      height={520}
      className="w-full h-auto rounded-md border border-[#222733] bg-[#0B0D11]"
    />
  );
};
