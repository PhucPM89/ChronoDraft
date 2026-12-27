import React from "react";
import { ShieldAlert, Sparkles, GitBranch } from "lucide-react";
import type { MultiverseAnalysis } from "../utils/multiverseTree";
import { getChampionPortraitUrl } from "../utils/ddragon";

interface MultiversePanelProps {
  analysis: MultiverseAnalysis | null;
  gameNumber: number;
  blueName: string;
  redName: string;
  canPick: boolean;
  onSelectChampion: (champion: string) => void;
}

export const MultiversePanel: React.FC<MultiversePanelProps> = ({
  analysis,
  gameNumber,
  blueName,
  redName,
  canPick,
  onSelectChampion,
}) => {
  if (!analysis) {
    return (
      <div className="py-12 text-center text-xs font-mono text-white/40">
        Computing Depth-2 Adversarial Minimax & Bo5 Multiverse Tree…
      </div>
    );
  }

  // Normalize scatter coordinates cleanly with tight data-adaptive range & zero label overlap
  const pts = analysis.candidates;
  const maxAbsX = Math.max(0.6, ...pts.map((p) => Math.abs(p.gameEVDeltaPct))) * 1.18;
  const maxAbsY = Math.max(0.4, ...pts.map((p) => Math.abs(p.bo5SeriesEVDeltaPct))) * 1.25;
  const toSvgX = (val: number) => 42 + ((val + maxAbsX) / (2 * maxAbsX)) * 356;
  const toSvgY = (val: number) => 122 - ((val + maxAbsY) / (2 * maxAbsY)) * 96;
  const zeroX = toSvgX(0);
  const zeroY = toSvgY(0);

  // Organize Bo5 Multiverse Tree columns by game number
  const games = Array.from(new Set(analysis.treeNodes.map((n) => n.game))).sort((a, b) => a - b);
  const colCount = Math.max(1, games.length);
  const nodePos = new Map<string, { x: number; y: number }>();
  for (let ci = 0; ci < games.length; ci++) {
    const g = games[ci];
    const colNodes = analysis.treeNodes
      .filter((n) => n.game === g)
      .sort((a, b) => b.blueScore - a.blueScore || a.redScore - b.redScore);
    const x = colCount === 1 ? 220 : 42 + (ci / (colCount - 1)) * 356;
    const stepY = 128 / Math.max(1, colNodes.length);
    colNodes.forEach((n, ri) => {
      nodePos.set(n.id, { x, y: 20 + stepY * (ri + 0.5) });
    });
  }

  return (
    <div className="space-y-4">
      {/* Top Telemetry Strip: Silver Scrapes & Expected Length */}
      <div className="grid grid-cols-3 gap-2 pb-3 border-b border-white/10">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-wider text-white/45">
            Silver Scrapes (2–2)
          </div>
          <div className="font-display text-2xl font-black text-[#C8AA6E] leading-tight">
            {(analysis.silverScrapesReachProb * 100).toFixed(1)}%
          </div>
        </div>
        <div>
          <div className="text-[10px] font-mono uppercase tracking-wider text-white/45">
            Expected Series
          </div>
          <div className="font-display text-2xl font-black text-white leading-tight">
            {analysis.expectedSeriesLength.toFixed(2)} <span className="text-xs font-mono text-white/45">GMS</span>
          </div>
        </div>
        <div>
          <div className="text-[10px] font-mono uppercase tracking-wider text-white/45">
            Trojan Horses
          </div>
          <div className="font-display text-2xl font-black text-[#60A5FA] leading-tight">
            {analysis.trojanHorses.length}{" "}
            <span className="text-xs font-mono text-white/45">FOUND</span>
          </div>
        </div>
      </div>

      {/* 1. TROJAN HORSE PARETO FRONTIER SCATTER */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-white/80">
            <Sparkles className="w-3.5 h-3.5 text-[#C8AA6E]" />
            Trojan Horse Pareto Frontier (G{gameNumber} EV vs Bo5 EV)
          </div>
          <span className="text-[10px] font-mono text-[#C8AA6E]">Top-Left = Sacrifice G{gameNumber} → Win Bo5</span>
        </div>
        <svg
          viewBox="0 0 440 144"
          className="w-full h-[144px] bg-white/[0.02] rounded border border-white/10"
        >
          {/* Highlighted Top-Left Trojan Horse Quadrant */}
          <rect
            x={46}
            y={22}
            width={Math.max(0, zeroX - 46)}
            height={Math.max(0, zeroY - 22)}
            fill="rgba(200, 170, 110, 0.10)"
          />
          <text x={52} y={34} fill="#C8AA6E" fontSize="8.5" fontFamily="monospace" fontWeight="700">
            TROJAN HORSE ZONE
          </text>

          {/* Axes */}
          <line x1={46} y1={zeroY} x2={416} y2={zeroY} stroke="rgba(255,255,255,0.16)" strokeDasharray="3 3" />
          <line x1={zeroX} y1={20} x2={zeroX} y2={126} stroke="rgba(255,255,255,0.16)" strokeDasharray="3 3" />
          <text x={412} y={zeroY - 4} fill="rgba(255,255,255,0.45)" fontSize="8" fontFamily="monospace" textAnchor="end">
            +G{gameNumber} EV →
          </text>
          <text x={zeroX + 4} y={29} fill="rgba(255,255,255,0.45)" fontSize="8" fontFamily="monospace">
            ↑ +Bo5 EV
          </text>

          {/* Candidate Points (staggered non-overlapping labels) */}
          {pts.map((c, idx) => {
            const cx = toSvgX(c.gameEVDeltaPct);
            const cy = toSvgY(c.bo5SeriesEVDeltaPct);
            const fill = c.isTrojanHorse ? "#C8AA6E" : idx === 0 ? "#60A5FA" : "#94A3B8";
            const showLabel = c.isTrojanHorse || idx < 4;
            const labelDy = idx % 2 === 0 ? -9 : 14;
            const anchor = cx > 340 ? "end" : "middle";
            return (
              <g
                key={c.champion}
                className={canPick ? "cursor-pointer" : ""}
                onClick={() => canPick && onSelectChampion(c.champion)}
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={c.isTrojanHorse || idx === 0 ? 5.5 : 4}
                  fill={fill}
                  stroke="#090B10"
                  strokeWidth={1.5}
                />
                {showLabel && (
                  <text
                    x={cx}
                    y={Math.max(24, Math.min(136, cy + labelDy))}
                    fill={c.isTrojanHorse ? "#FDE68A" : "#E2E8F0"}
                    fontSize="8.5"
                    fontFamily="monospace"
                    fontWeight={c.isTrojanHorse || idx === 0 ? "700" : "400"}
                    textAnchor={anchor}
                  >
                    {c.champion}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* 2. DEPTH-2 ADVERSARIAL MINIMAX TABLE */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-white/80">
            <ShieldAlert className="w-3.5 h-3.5 text-[#FB7185]" />
            Depth-2 Adversarial Minimax Floor (Worst-Case Enemy Reply)
          </div>
          <span className="text-[10px] font-mono text-white/40">Click row to lock</span>
        </div>

        <div className="space-y-1.5">
          {pts.slice(0, 5).map((c) => (
            <button
              key={c.champion}
              disabled={!canPick}
              onClick={() => onSelectChampion(c.champion)}
              className={`w-full text-left px-2.5 py-2 rounded transition flex items-center justify-between gap-2 ${
                c.isTrojanHorse
                  ? "bg-[#C8AA6E]/12 border-l-2 border-[#C8AA6E] hover:bg-[#C8AA6E]/20"
                  : "bg-white/[0.03] hover:bg-white/[0.06] border-l-2 border-transparent"
              } ${!canPick ? "opacity-65 cursor-default" : ""}`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={getChampionPortraitUrl(c.champion)}
                  alt={c.champion}
                  className="w-9 h-9 rounded-[4px] object-cover border border-white/15 shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-display text-base font-extrabold uppercase tracking-wide text-white truncate">
                      {c.champion}
                    </span>
                    <span className="text-[10px] font-mono text-white/45">{c.role}</span>
                    {c.isTrojanHorse && (
                      <span className="px-1.5 py-0.5 rounded-[2px] bg-[#C8AA6E] text-[#090B10] text-[8.5px] font-mono font-black">
                        TROJAN HORSE
                      </span>
                    )}
                  </div>
                  <div className="text-[10.5px] font-mono text-white/55 flex items-center gap-1.5 truncate">
                    <span>Enemy snaps:</span>
                    {c.enemyBestReply !== "None (Last Pick)" && (
                      <img
                        src={getChampionPortraitUrl(c.enemyBestReply)}
                        alt={c.enemyBestReply}
                        className="w-3.5 h-3.5 rounded-[2px] object-cover inline-block"
                      />
                    )}
                    <span className="text-[#FDA4AF] font-semibold">{c.enemyBestReply}</span>
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="font-mono text-xs font-bold text-[#60A5FA]">
                  {c.minimaxFloorPct.toFixed(1)}%{" "}
                  <span className="text-[9.5px] font-normal text-white/45">FLOOR</span>
                </div>
                <div className="font-mono text-[10px] text-white/45">
                  Greedy {c.greedyEVPct.toFixed(1)}%
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* 2b. EXACT Bo5 SCORELINE DISTRIBUTION HISTOGRAM (3-0 .. 0-3) */}
      {(() => {
        const bins = ["3-0", "3-1", "3-2", "2-3", "1-3", "0-3"].map((sc) => {
          const [bs, rs] = sc.split("-").map(Number);
          const p = analysis.treeNodes
            .filter((n) => n.outcome !== "ongoing" && n.blueScore === bs && n.redScore === rs)
            .reduce((s, n) => s + n.reachProb, 0);
          return { sc, pct: Math.round(p * 100), isBlue: bs === 3 };
        });
        return (
          <div>
            <div className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-white/75 mb-1.5">
              Exact Bo5 Series Scoreline Distribution
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {bins.map((b) => (
                <div key={b.sc} className="bg-white/[0.03] border border-white/10 rounded p-1.5 text-center font-mono">
                  <div className="h-9 flex items-end justify-center mb-1">
                    <div
                      className={`w-4 rounded-t ${b.isBlue ? "bg-[#3B82F6]" : "bg-[#E11D48]"}`}
                      style={{ height: `${Math.max(4, Math.min(36, Math.round(b.pct * 0.65)))}px` }}
                    />
                  </div>
                  <div className="text-[10px] font-bold text-white">{b.pct}%</div>
                  <div className="text-[9px] text-white/45">{b.sc}</div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* 3. BRANCHING Bo5 FEARLESS MULTIVERSE TREE */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-white/80">
            <GitBranch className="w-3.5 h-3.5 text-[#60A5FA]" />
            Bo5 Hard Fearless Multiverse Tree ({blueName} vs {redName})
          </div>
          <span className="text-[10px] font-mono text-white/45">Edge = Win / Loss Branch</span>
        </div>

        <svg
          viewBox="0 0 440 156"
          className="w-full h-[156px] bg-white/[0.02] rounded border border-white/10"
        >
          {/* Edges */}
          {analysis.treeNodes.map((n) => {
            if (!n.parentId) return null;
            const p1 = nodePos.get(n.parentId);
            const p2 = nodePos.get(n.id);
            if (!p1 || !p2) return null;
            const stroke =
              n.branchType === "win" ? "rgba(59, 130, 246, 0.55)" : "rgba(225, 29, 72, 0.45)";
            return (
              <line
                key={`e-${n.id}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={stroke}
                strokeWidth={Math.max(1, n.reachProb * 3.2)}
              />
            );
          })}

          {/* Nodes */}
          {analysis.treeNodes.map((n) => {
            const p = nodePos.get(n.id);
            if (!p) return null;
            const isSilver = n.blueScore === 2 && n.redScore === 2;
            const fill =
              n.outcome === "blue_win"
                ? "#2563EB"
                : n.outcome === "red_win"
                ? "#BE123C"
                : isSilver
                ? "#C8AA6E"
                : "#1E293B";
            return (
              <g key={n.id}>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={n.branchType === "root" || isSilver ? 8.5 : 6.5}
                  fill={fill}
                  stroke={isSilver ? "#FEF08A" : "rgba(255,255,255,0.45)"}
                  strokeWidth={1.2}
                />
                <text
                  x={p.x}
                  y={p.y + 2.5}
                  fill={isSilver ? "#090B10" : "#FFFFFF"}
                  fontSize="7"
                  fontFamily="monospace"
                  fontWeight="700"
                  textAnchor="middle"
                >
                  {n.blueScore}-{n.redScore}
                </text>
                <text
                  x={p.x}
                  y={p.y + 15.5}
                  fill="rgba(255,255,255,0.55)"
                  fontSize="7"
                  fontFamily="monospace"
                  textAnchor="middle"
                >
                  {Math.round(n.reachProb * 100)}%
                </text>
              </g>
            );
          })}

          {/* Column headers */}
          {games.map((g, ci) => {
            const x = colCount === 1 ? 220 : 42 + (ci / (colCount - 1)) * 356;
            return (
              <text
                key={`g-${g}`}
                x={x}
                y={12}
                fill="rgba(255,255,255,0.4)"
                fontSize="8"
                fontFamily="monospace"
                textAnchor="middle"
              >
                G{g} ({Math.min(40, (g - 1) * 10)} burned)
              </text>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
