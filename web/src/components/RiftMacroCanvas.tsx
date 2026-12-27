import React, { useEffect, useMemo, useRef, useState } from "react";
import { Play, Pause, RotateCcw } from "lucide-react";
import type { ChronoDraftIndex, RoleKey, TeamLoLDossier } from "../types";
import { buildRift5v5Simulation, interpolateRiftPos } from "../utils/riftSim5v5";
import { getChampionPortraitUrl } from "../utils/ddragon";

interface Props {
  index?: ChronoDraftIndex | null;
  blueTeam: TeamLoLDossier;
  redTeam: TeamLoLDossier;
  focusTeam: "blue" | "red";
  blueAssignment?: Partial<Record<RoleKey, string>>;
  redAssignment?: Partial<Record<RoleKey, string>>;
}

const RIFT_MAX = 14870;

/**
 * Official Summoner's Rift (map11.png, 0..14870) Macro Telemetry + LIVE 60FPS 5v5 TEAMFIGHT SIMULATOR (v8)
 */
export const RiftMacroCanvas: React.FC<Props> = ({
  index,
  blueTeam,
  redTeam,
  focusTeam,
  blueAssignment = {},
  redAssignment = {},
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mapImg, setMapImg] = useState<HTMLImageElement | null>(null);
  const [simPlaying, setSimPlaying] = useState<boolean>(true);
  const [simMin, setSimMin] = useState<number>(14.5);
  const [iso3D, setIso3D] = useState<boolean>(true);
  const portraitCacheRef = useRef<Record<string, HTMLImageElement>>({});

  const sim = useMemo(() => {
    if (!index) return null;
    return buildRift5v5Simulation(index, blueTeam, redTeam, blueAssignment, redAssignment);
  }, [index, blueTeam, redTeam, blueAssignment, redAssignment]);

  useEffect(() => {
    const img = new Image();
    img.src = "./data/map11.png";
    img.onload = () => setMapImg(img);
  }, []);

  // Preload official Riot Data Dragon champion portraits for all 10 Rift actors!
  useEffect(() => {
    if (!sim) return;
    for (const actor of sim.actors) {
      if (portraitCacheRef.current[actor.champion]) continue;
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = getChampionPortraitUrl(actor.champion);
      portraitCacheRef.current[actor.champion] = img;
    }
  }, [sim]);

  // Smooth 60fps simulation clock (0:00 -> 29:00 looping)
  useEffect(() => {
    if (!simPlaying || !sim) return;
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setSimMin((m) => {
        const next = m + dt * 2.2;
        return next > 29.0 ? 0.5 : next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [simPlaying, sim]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 520;
    const H = 520;
    const pad = 12;
    const inner = W - pad * 2;
    const toPx = (wx: number, wy: number): [number, number] => {
      if (!iso3D) {
        return [pad + (wx / RIFT_MAX) * inner, H - pad - (wy / RIFT_MAX) * inner];
      }
      // 3D Isometric Holographic Rift Projection!
      const nx = wx / RIFT_MAX - 0.5;
      const ny = wy / RIFT_MAX - 0.5;
      const ix = (nx + ny) * 0.707;
      const iy = (nx - ny) * 0.707 * 0.54;
      return [W * 0.5 + ix * (inner * 0.72), H * 0.54 + iy * (inner * 0.72)];
    };

    ctx.fillStyle = "#07090F";
    ctx.fillRect(0, 0, W, H);

    if (mapImg) {
      ctx.save();
      ctx.filter = "brightness(0.50) contrast(1.22) saturate(0.72)";
      if (iso3D) {
        ctx.translate(W * 0.5, H * 0.54);
        ctx.scale(1, 0.54);
        ctx.rotate(-Math.PI / 4);
        const s = inner * 0.72;
        ctx.drawImage(mapImg, -s / 2, -s / 2, s, s);
        ctx.strokeStyle = "rgba(200, 170, 110, 0.55)";
        ctx.lineWidth = 2.5;
        ctx.strokeRect(-s / 2, -s / 2, s, s);
      } else {
        ctx.drawImage(mapImg, pad, pad, inner, inner);
      }
      ctx.restore();
    }

    if (!iso3D) {
      ctx.strokeStyle = "rgba(200, 170, 110, 0.30)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(pad, pad, inner, inner);
    }

    const team = focusTeam === "blue" ? blueTeam : redTeam;
    const glowRgb = focusTeam === "blue" ? "59, 130, 246" : "225, 29, 72";

    // Real GRID 0-15m Early Kill / Gank Heat Cloud
    for (const [kx, ky] of team.macro.earlyKills) {
      const [px, py] = toPx(kx, ky);
      const grad = ctx.createRadialGradient(px, py, 1, px, py, 16);
      grad.addColorStop(0, `rgba(${glowRgb}, 0.36)`);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, 16, 0, Math.PI * 2);
      ctx.fill();
    }

    // Objective Pits: Voidgrubs/Baron & Dragon
    const drawPit = (wx: number, wy: number, col: string, title: string, stat: string) => {
      const [x, y] = toPx(wx, wy);
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, 18, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(11, 13, 17, 0.78)";
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.font = "700 8.5px 'JetBrains Mono', monospace";
      ctx.fillStyle = col;
      ctx.textAlign = "center";
      ctx.fillText(title, x, y - 22);
      ctx.font = "700 10px 'JetBrains Mono', monospace";
      ctx.fillStyle = "#F8FAFC";
      ctx.textBaseline = "middle";
      ctx.fillText(stat, x, y);
      ctx.restore();
    };
    drawPit(5007, 10471, "#C084FC", simMin >= 20 ? "BARON PIT" : "VOIDGRUBS", `${team.macro.avgGrubsPerGame}/g`);
    drawPit(9866, 4414, "#C8AA6E", "DRAGON PIT", `${team.macro.avgDragonsPerGame}/g`);

    // LIVE 5v5 TEAMFIGHT SHOCKWAVES & 10 REAL CHAMPION TOKENS!
    if (sim) {
      for (const ev of sim.events) {
        const dt = simMin - ev.minute;
        if (dt >= 0 && dt <= 2.4) {
          const [ex, ey] = toPx(ev.x, ev.y);
          const frac = dt / 2.4;
          ctx.save();
          ctx.beginPath();
          ctx.arc(ex, ey, 14 + frac * 54, 0, Math.PI * 2);
          ctx.strokeStyle =
            ev.side === "blue"
              ? `rgba(96, 165, 250, ${1 - frac})`
              : `rgba(251, 113, 133, ${1 - frac})`;
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.restore();
        }
      }

      // Draw glowing 3D spell-arc clash beams during objective teamfights!
      if (simMin >= 13.0 && simMin <= 25.5) {
        const blues = sim.actors.filter((a) => a.side === "blue");
        const reds = sim.actors.filter((a) => a.side === "red");
        for (let k = 0; k < Math.min(blues.length, reds.length); k++) {
          const [bx, by] = toPx(...interpolateRiftPos(blues[k].path, simMin));
          const [rx, ry] = toPx(...interpolateRiftPos(reds[k].path, simMin));
          if (Math.hypot(bx - rx, by - ry) < 110) {
            ctx.save();
            ctx.strokeStyle = k % 2 === 0 ? "rgba(96, 165, 250, 0.65)" : "rgba(251, 113, 133, 0.65)";
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(bx, by - (iso3D ? 18 : 0));
            ctx.quadraticCurveTo((bx + rx) / 2, Math.min(by, ry) - 38, rx, ry - (iso3D ? 18 : 0));
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      for (const actor of sim.actors) {
        const [wx, wy] = interpolateRiftPos(actor.path, simMin);
        const [gx, gy] = toPx(wx, wy);
        const px = gx;
        const py = iso3D ? gy - 16 : gy;
        if (iso3D) {
          ctx.fillStyle = "rgba(0,0,0,0.45)";
          ctx.beginPath();
          ctx.ellipse(gx, gy, 10, 5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = actor.side === "blue" ? "rgba(59,130,246,0.45)" : "rgba(225,29,72,0.45)";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(gx, gy);
          ctx.lineTo(px, py);
          ctx.stroke();
        }
        const r = 13;
        const borderCol = actor.side === "blue" ? "#3B82F6" : "#E11D48";
        const pImg = portraitCacheRef.current[actor.champion];

        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.closePath();
        ctx.fillStyle = "#090B10";
        ctx.fill();
        if (pImg && pImg.complete && pImg.naturalWidth > 0) {
          ctx.save();
          ctx.clip();
          ctx.drawImage(pImg, px - r, py - r, r * 2, r * 2);
          ctx.restore();
        }
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
      }
    }
  }, [blueTeam, redTeam, focusTeam, mapImg, sim, simMin, iso3D]);

  const activeEvent = useMemo(() => {
    if (!sim) return null;
    return [...sim.events].reverse().find((e) => e.minute <= simMin) || null;
  }, [sim, simMin]);

  const curGoldDiff = useMemo(() => {
    if (!sim || sim.goldDiffByMin.length === 0) return 0;
    const nearest = sim.goldDiffByMin.reduce((best, pt) =>
      Math.abs(pt.minute - simMin) < Math.abs(best.minute - simMin) ? pt : best
    );
    return nearest.blueGoldDiffK;
  }, [sim, simMin]);

  return (
    <div className="space-y-2">
      {sim && (
        <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono bg-white/[0.03] border border-white/10 rounded px-2.5 py-1.5">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setSimPlaying((v) => !v)}
              className="px-2 py-0.5 rounded bg-[#C8AA6E] text-[#090B10] font-bold inline-flex items-center gap-1"
            >
              {simPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              {simPlaying ? "Pause" : "5v5 Sim"}
            </button>
            <button
              onClick={() => setIso3D((v) => !v)}
              className={`px-2 py-0.5 rounded font-bold transition ${
                iso3D ? "bg-[#3B82F6] text-white" : "bg-white/10 text-white/75"
              }`}
              title="Toggle 3D Isometric Holographic Rift Diorama"
            >
              {iso3D ? "3D Iso" : "2D Map"}
            </button>
            <button
              onClick={() => setSimMin(0.5)}
              className="p-1 rounded bg-white/10 text-white/75 hover:text-white"
              title="Restart 0:00"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
            <span className="text-white font-bold ml-1">
              {Math.floor(simMin)}:{String(Math.floor((simMin % 1) * 60)).padStart(2, "0")}
            </span>
          </div>
          <span className={curGoldDiff >= 0 ? "text-[#60A5FA] font-bold" : "text-[#FB7185] font-bold"}>
            {curGoldDiff >= 0 ? `+${curGoldDiff}k ${blueTeam.name}` : `+${Math.abs(curGoldDiff)}k ${redTeam.name}`}
          </span>
        </div>
      )}

      <canvas
        ref={canvasRef}
        width={520}
        height={520}
        className="w-full h-auto rounded-md border border-[#222733] bg-[#0B0D11]"
      />

      {activeEvent && (
        <div className="px-2.5 py-1.5 rounded bg-white/[0.04] border-l-2 border-[#C8AA6E] text-[10.5px] font-mono text-[#FDE68A]">
          ⚡ {activeEvent.minute.toFixed(1)}m · {activeEvent.text}
        </div>
      )}
    </div>
  );
};
