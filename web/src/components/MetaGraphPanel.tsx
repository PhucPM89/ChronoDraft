import React from "react";
import { Network, Crosshair } from "lucide-react";
import type { MetaGraphResult } from "../utils/metaGraph";

interface Props {
  graph: MetaGraphResult | null;
  canPick: boolean;
  onSelectChampion: (c: string) => void;
}

export const MetaGraphPanel: React.FC<Props> = ({ graph, canPick, onSelectChampion }) => {
  if (!graph) {
    return (
      <div className="py-12 text-center text-xs font-mono text-white/40">
        Computing 1,697-game GRID Pro Meta Graph…
      </div>
    );
  }

  const W = 440;
  const H = 310;
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));

  return (
    <div className="space-y-3">
      {/* Top Graph Telemetry */}
      <div className="grid grid-cols-2 gap-3 pb-2.5 border-b border-white/10">
        <div>
          <div className="text-[10px] font-mono uppercase text-white/45">
            Meta Backbone Integrity
          </div>
          <div className="font-display text-2xl font-black text-white leading-tight">
            {graph.networkIntegrityPct}%{" "}
            <span className="text-[10.5px] font-mono text-white/45">ALIVE</span>
          </div>
        </div>
        <div>
          <div className="text-[10px] font-mono uppercase text-white/45">
            Keystone Cut-Vertex Target
          </div>
          {graph.topKeystoneTarget ? (
            <button
              disabled={!canPick}
              onClick={() => onSelectChampion(graph.topKeystoneTarget!.champion)}
              className="inline-flex items-center gap-1.5 font-display text-2xl font-black text-[#C8AA6E] hover:text-[#FDE68A] leading-tight transition disabled:opacity-60"
              title="Click to ban/pick the highest-centrality keystone hub!"
            >
              {graph.topKeystoneTarget.champion.toUpperCase()}
              <Crosshair className="w-4 h-4" />
            </button>
          ) : (
            <div className="font-display text-xl font-black text-white/40">—</div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between text-[10px] font-mono text-white/55">
        <span className="inline-flex items-center gap-1.5">
          <Network className="w-3.5 h-3.5 text-[#C8AA6E]" />
          GRID Synergy & Counter Constellation (Click node to lock)
        </span>
        <span>
          <span className="text-[#C8AA6E]">― Synergy</span> ·{" "}
          <span className="text-[#FB7185]">-- Counter</span>
        </span>
      </div>

      {/* Interactive SVG Constellation */}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-[310px] rounded bg-[#07090F] border border-white/10"
      >
        {/* Role Sector Labels */}
        {(
          [
            ["TOP", 72, 24],
            ["JGL", 285, 24],
            ["MID", 408, 178],
            ["BOT", 252, 298],
            ["SUP", 58, 250],
          ] as const
        ).map(([r, rx, ry]) => (
          <text
            key={r}
            x={rx}
            y={ry}
            fill="rgba(255,255,255,0.18)"
            fontSize="11"
            fontFamily="monospace"
            fontWeight="800"
            textAnchor="middle"
          >
            {r}
          </text>
        ))}

        {/* Synergy & Counter Edges */}
        {graph.edges.map((e, i) => {
          const a = nodeById.get(e.source);
          const b = nodeById.get(e.target);
          if (!a || !b) return null;
          const dead =
            a.status === "burned" ||
            a.status === "banned" ||
            b.status === "burned" ||
            b.status === "banned";
          return (
            <line
              key={i}
              x1={a.x * W}
              y1={a.y * H}
              x2={b.x * W}
              y2={b.y * H}
              stroke={
                dead
                  ? "rgba(255,255,255,0.05)"
                  : e.kind === "synergy"
                  ? "rgba(200, 170, 110, 0.42)"
                  : "rgba(225, 29, 72, 0.42)"
              }
              strokeWidth={dead ? 0.7 : Math.max(1.1, e.weight * 2.4)}
              strokeDasharray={e.kind === "counter" ? "4 3" : undefined}
            />
          );
        })}

        {/* Champion Nodes */}
        {graph.nodes.map((n) => {
          const cx = n.x * W;
          const cy = n.y * H;
          const isKeystone = graph.topKeystoneTarget?.champion === n.id;
          const r = isKeystone ? 10 : Math.max(5.5, Math.min(9, 4.5 + n.hubCentrality * 0.45));
          const dead = n.status === "burned" || n.status === "banned";
          const fill =
            n.status === "blue_pick"
              ? "#3B82F6"
              : n.status === "red_pick"
              ? "#E11D48"
              : dead
              ? "#1E293B"
              : isKeystone
              ? "#C8AA6E"
              : "#CBD5E1";

          return (
            <g
              key={n.id}
              className={!dead && canPick ? "cursor-pointer" : ""}
              onClick={() => !dead && canPick && onSelectChampion(n.id)}
            >
              {isKeystone && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={r + 5}
                  fill="none"
                  stroke="#C8AA6E"
                  strokeWidth="1.2"
                  strokeDasharray="3 2"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill={fill}
                stroke={dead ? "rgba(255,255,255,0.18)" : "#090B10"}
                strokeWidth="1.4"
              />
              <text
                x={cx}
                y={cy - r - 3}
                fill={dead ? "rgba(255,255,255,0.22)" : isKeystone ? "#FDE68A" : "#E2E8F0"}
                fontSize={isKeystone ? "9.5" : "8"}
                fontFamily="monospace"
                fontWeight={isKeystone || n.status === "blue_pick" || n.status === "red_pick" ? "800" : "500"}
                textAnchor="middle"
              >
                {n.id}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
