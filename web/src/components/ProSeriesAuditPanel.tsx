import React, { useMemo, useState } from "react";
import { GitBranch, Award, AlertTriangle, CheckCircle2 } from "lucide-react";
import type { ChronoDraftIndex, TeamLoLDossier } from "../types";
import { getChampionPortraitUrl } from "../utils/ddragon";
import {
  auditProSeriesGame,
  buildForkSnapshot,
  type ProSeriesForkSnapshot,
  type ProSeriesRecord,
} from "../utils/proSeriesAudit";

interface Props {
  seriesList: ProSeriesRecord[];
  index: ChronoDraftIndex;
  teamCache: Record<string, TeamLoLDossier>;
  onEnsureTeams: (teamIds: string[]) => void;
  onForkIntoLiveDesk: (snapshot: ProSeriesForkSnapshot) => void;
}

const GRADE_STYLE: Record<string, string> = {
  "!!": "bg-[#C8AA6E] text-[#090B10] border-[#C8AA6E]",
  "★": "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
  "✓": "bg-white/10 text-white/75 border-white/15",
  "?!": "bg-amber-500/20 text-amber-300 border-amber-500/40",
  "??": "bg-rose-500/20 text-rose-300 border-rose-500/40",
};

export const ProSeriesAuditPanel: React.FC<Props> = ({
  seriesList,
  index,
  teamCache,
  onEnsureTeams,
  onForkIntoLiveDesk,
}) => {
  const [selectedSeriesId, setSelectedSeriesId] = useState<string>(
    seriesList[0]?.seriesId ?? ""
  );
  const [selectedGameNum, setSelectedGameNum] = useState<number>(5);

  const series = useMemo(
    () => seriesList.find((s) => s.seriesId === selectedSeriesId) ?? seriesList[0] ?? null,
    [seriesList, selectedSeriesId]
  );

  const activeGame = useMemo(() => {
    if (!series) return null;
    return (
      series.games.find((g) => g.gameNumber === selectedGameNum) ??
      series.games[series.games.length - 1] ??
      null
    );
  }, [series, selectedGameNum]);

  // Trigger lazy load for series teams if not yet cached
  React.useEffect(() => {
    if (!activeGame) return;
    const missing = [activeGame.blueTeamId, activeGame.redTeamId].filter((id) => !teamCache[id]);
    if (missing.length > 0) onEnsureTeams(missing);
  }, [activeGame, teamCache, onEnsureTeams]);

  const report = useMemo(() => {
    if (!series || !activeGame) return null;
    const bTeam = teamCache[activeGame.blueTeamId];
    const rTeam = teamCache[activeGame.redTeamId];
    if (!bTeam || !rTeam) return null;
    return auditProSeriesGame(series, activeGame.gameNumber, bTeam, rTeam, index);
  }, [series, activeGame, teamCache, index]);

  if (!series || !activeGame) {
    return (
      <div className="text-xs font-mono text-white/50 py-6">
        Loading real 5-game pro Hard Fearless series archive...
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Series Selector */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-mono uppercase tracking-wider text-white/45">
            REAL PRO 5-GAME FEARLESS ARCHIVE (GRID)
          </span>
          <span className="text-[10px] font-mono text-emerald-400">
            Patch {series.patch}
          </span>
        </div>
        <select
          value={series.seriesId}
          onChange={(e) => {
            setSelectedSeriesId(e.target.value);
            setSelectedGameNum(5);
          }}
          className="w-full px-2.5 py-1.5 rounded bg-[#0E131E] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-[#C8AA6E]"
        >
          {seriesList.map((s) => (
            <option key={s.seriesId} value={s.seriesId}>
              {s.isCloud9 ? "★ " : ""}
              {s.label} · {s.games.length}G (Patch {s.patch})
            </option>
          ))}
        </select>
      </div>

      {/* Game 1..5 Switcher */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {series.games.map((g) => {
          const burnedCnt = (g.gameNumber - 1) * 10;
          const active = g.gameNumber === activeGame.gameNumber;
          const winnerName = g.winnerSide === "blue" ? g.blueTeamName : g.redTeamName;
          return (
            <button
              key={g.gameNumber}
              onClick={() => setSelectedGameNum(g.gameNumber)}
              title={`Winner: ${winnerName}`}
              className={`px-2 py-1 rounded text-[10px] font-mono border transition ${
                active
                  ? "bg-[#C8AA6E]/20 border-[#C8AA6E] text-[#F2D99B] font-bold"
                  : "bg-white/[0.03] border-white/10 text-white/55 hover:text-white"
              }`}
            >
              G{g.gameNumber} · {burnedCnt}B
            </button>
          );
        })}
        <button
          onClick={() => {
            const snap = buildForkSnapshot(series, activeGame.gameNumber, 6);
            if (snap) onForkIntoLiveDesk(snap);
          }}
          className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#00AEFF]/15 border border-[#00AEFF]/45 text-[#7AD6FF] hover:bg-[#00AEFF]/25 text-[10px] font-mono font-bold transition"
          title="Load this exact pro game after Phase-1 Bans (B1) into the live interactive Solver"
        >
          <GitBranch className="w-3 h-3" /> Fork @ B1
        </button>
      </div>

      {!report ? (
        <div className="text-[11px] font-mono text-white/45 py-4">
          Loading team dossiers ({activeGame.blueTeamName} vs {activeGame.redTeamName})...
        </div>
      ) : (
        <>
          {/* Matchup & Draft Accuracy Strip */}
          <div className="grid grid-cols-2 gap-2 p-2.5 rounded bg-white/[0.03] border border-white/10 text-[10.5px] font-mono">
            <div>
              <div className="text-[#4CC9FF] font-bold truncate">
                BLUE: {activeGame.blueTeamName}
                {activeGame.winnerSide === "blue" && " ✓"}
              </div>
              <div className="text-white/60 mt-0.5">
                Draft Accuracy: <span className="text-white font-bold">{report.blueAccuracyPct}%</span>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[#FF6B81] font-bold truncate">
                {activeGame.winnerSide === "red" && "✓ "}
                RED: {activeGame.redTeamName}
              </div>
              <div className="text-white/60 mt-0.5">
                Draft Accuracy: <span className="text-white font-bold">{report.redAccuracyPct}%</span>
              </div>
            </div>
            <div className="col-span-2 pt-1.5 border-t border-white/10 flex items-center justify-between text-[10px]">
              <span className="text-white/50">
                Entering G{activeGame.gameNumber}:{" "}
                <strong className="text-white">
                  {report.blueScoreEntering}-{report.redScoreEntering}
                </strong>{" "}
                · <strong className="text-[#C8AA6E]">{report.burnedEntering.length} Fearless Burned</strong>
              </span>
              <span className="text-white/60">
                Actual Winner:{" "}
                <strong className={activeGame.winnerSide === "blue" ? "text-[#4CC9FF]" : "text-[#FF6B81]"}>
                  {activeGame.winnerSide === "blue" ? activeGame.blueTeamName : activeGame.redTeamName}
                </strong>
              </span>
            </div>
          </div>

          {/* Chess.com-Style Interactive Bo5 Series Evaluation Graph (BB1 -> R5, click any point to Fork!) */}
          <div className="p-2 rounded bg-[#0A0E17] border border-white/10 space-y-1">
            <div className="flex items-center justify-between text-[9.5px] font-mono text-white/50">
              <span>Bo5 SERIES EVAL GRAPH (BB1 → R5 · CLICK ANY TURN TO FORK)</span>
              <span className="text-[#4CC9FF]">
                Final Blue {Math.round(report.finalBlueWinProb * 100)}%
              </span>
            </div>
            <svg viewBox="0 0 360 66" className="w-full h-[66px] block">
              <line x1="8" y1="33" x2="352" y2="33" stroke="rgba(255,255,255,0.14)" strokeDasharray="3 3" />
              <polygon
                fill="rgba(76, 201, 255, 0.14)"
                points={[
                  "8,33",
                  ...report.moves.map((m, i) => {
                    const x = 8 + (i / Math.max(1, report.moves.length - 1)) * 344;
                    const y = 60 - Math.max(0.08, Math.min(0.92, m.bo5BlueProbAfter)) * 54;
                    return `${x.toFixed(1)},${y.toFixed(1)}`;
                  }),
                  "352,33",
                ].join(" ")}
              />
              <polyline
                fill="none"
                stroke="#4CC9FF"
                strokeWidth="2"
                points={report.moves
                  .map((m, i) => {
                    const x = 8 + (i / Math.max(1, report.moves.length - 1)) * 344;
                    const y = 60 - Math.max(0.08, Math.min(0.92, m.bo5BlueProbAfter)) * 54;
                    return `${x.toFixed(1)},${y.toFixed(1)}`;
                  })
                  .join(" ")}
              />
              {report.moves.map((m, i) => {
                const x = 8 + (i / Math.max(1, report.moves.length - 1)) * 344;
                const y = 60 - Math.max(0.08, Math.min(0.92, m.bo5BlueProbAfter)) * 54;
                const fill =
                  m.symbol === "??"
                    ? "#FB7185"
                    : m.symbol === "!!"
                    ? "#C8AA6E"
                    : m.symbol === "?!"
                    ? "#FBBF24"
                    : "#4CC9FF";
                const r = m.symbol === "??" || m.symbol === "!!" ? 3.8 : 2.3;
                return (
                  <circle
                    key={m.stepIdx}
                    cx={x}
                    cy={y}
                    r={r}
                    fill={fill}
                    className="cursor-pointer hover:opacity-100 opacity-90"
                    onClick={() => {
                      const snap = buildForkSnapshot(series, activeGame.gameNumber, m.stepIdx);
                      if (snap) onForkIntoLiveDesk(snap);
                    }}
                  >
                    <title>
                      {`${m.code} ${m.champion} (${m.symbol}) · Blue Bo5 ${Math.round(
                        m.bo5BlueProbAfter * 100
                      )}% — click to Fork`}
                    </title>
                  </circle>
                );
              })}
            </svg>
          </div>

          {/* Biggest Pro Blunder & Best Pinch Callouts */}
          <div className="grid grid-cols-1 gap-1.5">
            {report.biggestBlunder && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-rose-500/10 border border-rose-500/30 text-[10.5px] font-mono">
                <div className="flex items-center gap-1.5 min-w-0">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span className="text-rose-200 truncate">
                    <strong>{report.biggestBlunder.code}</strong> ({report.biggestBlunder.champion}){" "}
                    {report.biggestBlunder.evDeltaPct.toFixed(2)}% EV → Solver preferred{" "}
                    <strong className="text-white">{report.biggestBlunder.bestChampion}</strong>
                  </span>
                </div>
                <button
                  onClick={() => {
                    const snap = buildForkSnapshot(series, activeGame.gameNumber, report.biggestBlunder!.stepIdx);
                    if (snap) onForkIntoLiveDesk(snap);
                  }}
                  className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-rose-200 hover:bg-rose-500/35 text-[9.5px] font-bold shrink-0"
                >
                  Fix It →
                </button>
              </div>
            )}
            {report.bestPinch && (
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#C8AA6E]/10 border border-[#C8AA6E]/35 text-[10.5px] font-mono text-[#F2D99B]">
                <Award className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  Top Fearless Move: <strong>{report.bestPinch.code}</strong> {report.bestPinch.champion} (
                  {report.bestPinch.symbol} {report.bestPinch.label})
                </span>
              </div>
            )}
          </div>

          {/* 20-Turn Real Draft Audit Table */}
          <div className="space-y-1">
            {report.moves.map((m) => (
              <div
                key={m.stepIdx}
                className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-white/[0.025] hover:bg-white/[0.05] border border-white/5 text-[10.5px] font-mono"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-8 text-center font-bold text-[9.5px] ${
                      m.side === "blue" ? "text-[#4CC9FF]" : "text-[#FF6B81]"
                    }`}
                  >
                    {m.code}
                  </span>
                  <img
                    src={getChampionPortraitUrl(m.champion)}
                    alt={m.champion}
                    className="w-5 h-5 rounded-sm object-cover border border-white/15 shrink-0"
                  />
                  <span className="text-white font-semibold truncate">{m.champion}</span>
                  <span
                    className={`px-1 py-0.5 rounded border text-[9px] font-bold leading-none ${
                      GRADE_STYLE[m.symbol] ?? GRADE_STYLE["✓"]
                    }`}
                  >
                    {m.symbol}
                  </span>
                  {m.evDeltaPct < -0.4 && m.bestChampion !== m.champion && (
                    <span className="text-[9.5px] text-white/45 truncate hidden sm:inline">
                      best: {m.bestChampion}
                    </span>
                  )}
                </div>

                <button
                  onClick={() => {
                    const snap = buildForkSnapshot(series, activeGame.gameNumber, m.stepIdx);
                    if (snap) onForkIntoLiveDesk(snap);
                  }}
                  className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-[#00AEFF]/20 border border-white/10 hover:border-[#00AEFF]/40 text-white/60 hover:text-[#7AD6FF] text-[9px] shrink-0 transition"
                  title={`Fork series right before ${m.code} to test counterfactuals`}
                >
                  Fork
                </button>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-[9.5px] font-mono text-white/40 pt-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
            <span>100% real pro draft sequences extracted from GRID Starter Dataset (§4b excerpt).</span>
          </div>
        </>
      )}
    </div>
  );
};
