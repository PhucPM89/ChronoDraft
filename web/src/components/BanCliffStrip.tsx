import React from "react";
import { Flame, Calendar, Ban } from "lucide-react";
import type { TeamLoLDossier } from "../types";

interface Props {
  enemyTeam: TeamLoLDossier;
  patchFilter: "all" | "recent";
  onChangePatchFilter: (mode: "all" | "recent") => void;
  canBan: boolean;
  onQuickBan: (champ: string) => void;
  unavailable: Set<string>;
}

/**
 * Surfaces empirical Cross-Game Fearless Ban Cliffs ("Ban X -> Enemy G2-G5 WR drops -Y%")
 * and Patch 16.x recency splits derived directly from GRID starter series.
 */
export const BanCliffStrip: React.FC<Props> = ({
  enemyTeam,
  patchFilter,
  onChangePatchFilter,
  canBan,
  onQuickBan,
  unavailable,
}) => {
  const cliffs = (enemyTeam.banCliffs ?? []).filter((c) => !unavailable.has(c.champion)).slice(0, 3);
  const ps = enemyTeam.patchSummary;

  return (
    <div className="rounded border border-[#222733] bg-[#0B0E14] p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-rose-300">
          <Flame className="w-3.5 h-3.5 text-rose-400" />
          Cross-Game Fearless Ban Cliffs · {enemyTeam.name}
        </span>
        {ps && ps.recentGames > 0 && (
          <div className="inline-flex items-center gap-1 bg-white/[0.04] rounded p-0.5 border border-white/10 text-[9.5px] font-mono">
            <Calendar className="w-3 h-3 text-[#C8AA6E] ml-1" />
            <button
              onClick={() => onChangePatchFilter("all")}
              className={`px-1.5 py-0.5 rounded transition ${
                patchFilter === "all" ? "bg-[#C8AA6E] text-[#090B10] font-bold" : "text-white/60 hover:text-white"
              }`}
            >
              All ({enemyTeam.games}g)
            </button>
            <button
              onClick={() => onChangePatchFilter("recent")}
              className={`px-1.5 py-0.5 rounded transition ${
                patchFilter === "recent" ? "bg-[#C8AA6E] text-[#090B10] font-bold" : "text-white/60 hover:text-white"
              }`}
            >
              {ps.recentLabel} ({ps.recentGames}g · {(ps.recentWinRate * 100).toFixed(0)}% WR)
            </button>
          </div>
        )}
      </div>

      {patchFilter === "recent" && ps && ps.recentTopChamps.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[9.5px] font-mono bg-[#C8AA6E]/10 border border-[#C8AA6E]/30 rounded px-2 py-1 text-[#FDE68A]">
          <span className="font-bold uppercase">{ps.recentLabel} Priority:</span>
          {ps.recentTopChamps.slice(0, 5).map((c) => (
            <span key={c.champion} className="px-1.5 py-0.5 rounded bg-black/40 border border-[#C8AA6E]/30">
              {c.champion} {c.games}g ({Math.round(c.winRate * 100)}%)
            </span>
          ))}
        </div>
      )}

      {cliffs.length > 0 ? (
        <div className="grid grid-cols-1 gap-1.5">
          {cliffs.map((c) => (
            <div
              key={c.champion}
              className="flex items-center justify-between gap-2 px-2 py-1.5 rounded bg-rose-500/[0.08] border border-rose-500/25 text-[10px] font-mono"
            >
              <div className="min-w-0">
                <span className="font-bold text-white">Ban {c.champion}</span>
                <span className="text-rose-300 font-bold ml-1.5">
                  → G2–G5 WR drops -{c.wrDropPct.toFixed(1)}%
                </span>
                <div className="text-[9px] text-white/55">
                  With {c.champion}: {Math.round(c.winRateWith * 100)}% ({c.gamesWith}g) vs Denied G2–G5:{" "}
                  {Math.round(c.winRateDeniedG25 * 100)}% ({c.gamesDeniedG25}g)
                </div>
              </div>
              {canBan && (
                <button
                  onClick={() => onQuickBan(c.champion)}
                  className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/50 text-rose-200 font-bold text-[9.5px] transition"
                >
                  <Ban className="w-3 h-3" /> Ban
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="text-[10px] font-mono text-white/50">
          All major empirical Game 2–5 Ban Cliffs for {enemyTeam.name} are already burned or banned.
        </div>
      )}
    </div>
  );
};
