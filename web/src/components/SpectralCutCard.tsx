import React from "react";
import { Ban, Network } from "lucide-react";
import type { SpectralChokepointReport } from "../utils/spectralCut";

interface Props {
  report: SpectralChokepointReport;
  canBan: boolean;
  onQuickBan: (champ: string) => void;
}

/**
 * Live Spectral Graph-Laplacian Min-Cut Visualizer:
 * Displays the opponent's GRID synergy graph and highlights the exact 2-ban Articulation Cut
 * that maximally collapses Fiedler Algebraic Connectivity (lambda_2).
 */
export const SpectralCutCard: React.FC<Props> = ({ report, canBan, onQuickBan }) => {
  if (report.nodes.length < 4) return null;

  const W = 380;
  const H = 160;
  const cx = W / 2;
  const cy = H / 2;
  const rx = 148;
  const ry = 58;

  const coords = new Map<string, { x: number; y: number }>();
  report.nodes.forEach((nd, i) => {
    const ang = (i / report.nodes.length) * Math.PI * 2 - Math.PI / 2;
    coords.set(nd.champion, {
      x: cx + Math.cos(ang) * rx,
      y: cy + Math.sin(ang) * ry,
    });
  });

  return (
    <div className="rounded-lg border border-violet-400/40 bg-violet-500/[0.06] p-3 space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1.5 text-[10.5px] font-mono font-bold text-violet-300">
          <Network className="w-3.5 h-3.5" /> SPECTRAL LAPLACIAN MIN-CUT (FIEDLER λ₂)
        </span>
        <span className="text-[10px] font-mono text-emerald-300 font-bold">
          λ₂: {report.lambda2Before.toFixed(2)} → {report.lambda2After.toFixed(2)} (-{report.shatterPct}%)
        </span>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[146px] rounded bg-black/50 border border-white/10">
        {report.edges.map((e, idx) => {
          const a = coords.get(e.a);
          const b = coords.get(e.b);
          if (!a || !b) return null;
          return (
            <line
              key={idx}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={e.severed ? "rgba(244, 63, 94, 0.55)" : "rgba(167, 139, 250, 0.32)"}
              strokeWidth={e.severed ? 1.4 : Math.max(0.8, Math.min(2.2, e.weight))}
              strokeDasharray={e.severed ? "3 3" : undefined}
            />
          );
        })}

        {report.nodes.map((nd) => {
          const p = coords.get(nd.champion)!;
          return (
            <g key={nd.champion}>
              <circle
                cx={p.x}
                cy={p.y}
                r={nd.isCutTarget ? 6.5 : 4}
                fill={nd.isCutTarget ? "#F43F5E" : "#A78BFA"}
                stroke={nd.isCutTarget ? "#FFE4E6" : "#1E1B4B"}
                strokeWidth={1.4}
              />
              <text
                x={p.x}
                y={p.y < cy ? p.y - 9 : p.y + 13}
                textAnchor="middle"
                fill={nd.isCutTarget ? "#FDA4AF" : "#E2E8F0"}
                fontSize="8.5"
                fontFamily="monospace"
                fontWeight={nd.isCutTarget ? "bold" : "normal"}
              >
                {nd.champion}
              </text>
            </g>
          );
        })}
      </svg>

      {report.cutPair.length === 2 && (
        <div className="flex items-center justify-between gap-2 text-[10px] font-mono bg-black/40 border border-rose-400/30 rounded px-2.5 py-1.5">
          <span className="text-white/85">
            Optimal 2-Ban Fracture:{" "}
            <strong className="text-rose-300">
              {report.cutPair[0]} + {report.cutPair[1]}
            </strong>{" "}
            <span className="text-white/50">({report.elapsedMs}ms Jacobi exact)</span>
          </span>
          {canBan && (
            <button
              onClick={() => onQuickBan(report.cutPair[0]!)}
              className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/60 text-rose-200 font-bold text-[9.5px]"
            >
              <Ban className="w-3 h-3" /> Cut {report.cutPair[0]}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
