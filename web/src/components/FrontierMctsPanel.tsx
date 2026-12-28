import React, { useMemo } from "react";
import { Cpu, Flame, Share2, Sparkles, UserCheck } from "lucide-react";
import type { ChronoDraftIndex, TeamLoLDossier } from "../types";
import { buildCausalDecisionTree, runBo5FearlessMcts } from "../utils/bo5Mcts";
import { buildCoachDigitalTwin } from "../utils/coachTwin";
import { findSpectralChokepointCut } from "../utils/spectralCut";
import { getChampionPortraitUrl } from "../utils/ddragon";
import { SpectralCutCard } from "./SpectralCutCard";

interface Props {
  index: ChronoDraftIndex;
  blueTeam: TeamLoLDossier;
  redTeam: TeamLoLDossier;
  gameNumber: number;
  blueScore: number;
  redScore: number;
  burnedChamps: string[];
  blueBans: string[];
  redBans: string[];
  bluePicks: string[];
  redPicks: string[];
  actingSide: "blue" | "red";
  action: "pick" | "ban";
  canAct: boolean;
  onChooseChampion: (champ: string) => void;
  onCopyShareLink: () => void;
  linkCopied: boolean;
}

/**
 * ChronoDraft v8.0 Frontier MCTS & Digital Twin Coach Panel:
 * 1) Live 1,200-Rollout Cross-Game Hard Fearless UCB1 MCTS Tree
 * 2) Personalized Opponent Coach Digital Twin & 100-Series Kryptonite Ban Blueprint
 * 3) Zero-Backend Shareable Stage Link (#cd=...)
 */
export const FrontierMctsPanel: React.FC<Props> = ({
  index,
  blueTeam,
  redTeam,
  gameNumber,
  blueScore,
  redScore,
  burnedChamps,
  blueBans,
  redBans,
  bluePicks,
  redPicks,
  actingSide,
  action,
  canAct,
  onChooseChampion,
  onCopyShareLink,
  linkCopied,
}) => {
  const mcts = useMemo(
    () =>
      runBo5FearlessMcts({
        index,
        blueTeam,
        redTeam,
        gameNumber,
        blueScore,
        redScore,
        burnedChamps,
        blueBans,
        redBans,
        bluePicks,
        redPicks,
        actingSide,
        action,
        rollouts: 1200,
      }),
    [index, blueTeam, redTeam, gameNumber, blueScore, redScore, burnedChamps, blueBans, redBans, bluePicks, redPicks, actingSide, action]
  );

  const twin = useMemo(() => buildCoachDigitalTwin(blueTeam, redTeam), [blueTeam, redTeam]);
  const causalTree = useMemo(
    () => buildCausalDecisionTree(mcts, redTeam, new Set([...burnedChamps, ...blueBans, ...redBans, ...bluePicks, ...redPicks]), blueTeam),
    [mcts, redTeam, burnedChamps, blueBans, redBans, bluePicks, redPicks, blueTeam]
  );
  const spectralCut = useMemo(
    () =>
      findSpectralChokepointCut(
        index,
        redTeam,
        new Set([...burnedChamps, ...blueBans, ...redBans, ...bluePicks, ...redPicks])
      ),
    [index, redTeam, burnedChamps, blueBans, redBans, bluePicks, redPicks]
  );

  return (
    <div className="space-y-3">
      {/* World-First Spectral Graph-Laplacian Min-Cut Surgery (Fiedler lambda_2) */}
      <SpectralCutCard
        report={spectralCut}
        canBan={canAct && action === "ban"}
        onQuickBan={onChooseChampion}
      />
      {/* Live Cross-Game Bo5 UCB1 MCTS Rollout Tree */}
      <div className="rounded-lg border border-sky-400/40 bg-sky-500/[0.06] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-mono font-bold text-sky-300">
            <Cpu className="w-3.5 h-3.5" /> LIVE CROSS-GAME Bo5 MCTS ({mcts.rollouts.toLocaleString()} ROLLOUTS)
          </span>
          <span className="text-[10px] font-mono text-emerald-300">
            {mcts.elapsedMs}ms · ±{mcts.standardErrorPct}% SE
          </span>
        </div>

        <div className="space-y-1.5">
          {mcts.branches.slice(0, 5).map((br, i) => (
            <button
              key={br.champion}
              disabled={!canAct}
              onClick={() => onChooseChampion(br.champion)}
              className={`w-full text-left rounded p-2 border transition flex items-center gap-2.5 ${
                i === 0
                  ? "bg-[#C8AA6E]/15 border-[#C8AA6E]/55 hover:bg-[#C8AA6E]/25"
                  : "bg-black/40 border-white/10 hover:border-white/30"
              }`}
            >
              <img
                src={getChampionPortraitUrl(br.champion)}
                alt={br.champion}
                className="w-9 h-9 rounded object-cover border border-white/15 shrink-0"
              />
              <div className="min-w-0 flex-1 font-mono">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-white truncate">
                    {br.champion} <span className="text-white/45 text-[9.5px]">{br.role}</span>
                    {br.isCrossGameGambit && (
                      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-violet-500/30 border border-violet-400/60 text-violet-200 text-[8.5px]">
                        CROSS-GAME GAMBIT
                      </span>
                    )}
                  </span>
                  <span className="text-sky-300 font-black shrink-0">{br.bo5WinProbPct}% Bo5</span>
                </div>
                <div className="mt-1 h-1.5 rounded bg-white/10 overflow-hidden">
                  <div className="h-full bg-sky-400 rounded" style={{ width: `${Math.min(100, br.visitSharePct * 2)}%` }} />
                </div>
                <div className="flex items-center justify-between text-[9.5px] text-white/55 mt-0.5">
                  <span>{br.visits} UCB1 visits ({br.visitSharePct}%)</span>
                  <span>
                    G{gameNumber}: {br.currentGameWinProbPct}% · G4–G5 Edge:{" "}
                    <strong className={br.g45StarvationEdgePct >= 0 ? "text-emerald-300" : "text-rose-300"}>
                      {br.g45StarvationEdgePct >= 0 ? "+" : ""}
                      {br.g45StarvationEdgePct}%
                    </strong>
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* 3-Tier Adversarial Causal Decision Tree */}
      {causalTree.length > 0 && (
        <div className="rounded-lg border border-amber-400/35 bg-amber-500/[0.05] p-2.5 space-y-1.5 font-mono text-[10px]">
          <div className="text-amber-300 font-bold uppercase text-[9.5px]">3-TIER CAUSAL DECISION TREE (OUR MOVE → ENEMY REPLY → Bo5)</div>
          {causalTree.map((br) => (
            <div key={br.ourMove} className="bg-black/45 border border-white/10 rounded p-2 space-y-1">
              <div className="flex items-center justify-between text-white font-bold">
                <span>If {blueTeam.name}: {br.ourMove}</span>
                <span className="text-sky-300">{br.ourBo5ProbPct}% Bo5</span>
              </div>
              {br.enemyReplies.map((rep) => (
                <div key={rep.champion} className="flex items-center justify-between text-[9.5px] pl-3 border-l border-rose-400/50 text-white/75">
                  <span>↳ {redTeam.name} replies <strong className="text-rose-300">{rep.champion}</strong> ({rep.probPct}%)</span>
                  <span className="text-emerald-300 font-bold">{rep.resultingBo5Pct}% Bo5</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Opponent Coach Digital Twin & 100-Series Kryptonite Blueprint */}
      <div className="rounded-lg border border-rose-400/35 bg-rose-500/[0.06] p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-mono font-bold text-rose-300">
            <UserCheck className="w-3.5 h-3.5" /> DIGITAL TWIN COACH · {twin.teamName}
          </span>
          <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-200 text-[9px] font-mono font-bold">
            {twin.archetype}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5 font-mono text-[10px]">
          <div className="rounded bg-black/45 border border-white/10 p-1.5">
            <div className="text-[8.5px] text-white/45">COMFORT BIAS</div>
            <div className="text-sm font-black text-white">{twin.comfortBiasPct}%</div>
          </div>
          <div className="rounded bg-black/45 border border-white/10 p-1.5">
            <div className="text-[8.5px] text-white/45">WEAKEST POOL</div>
            <div className="text-xs font-black text-amber-300 truncate">
              {twin.topVulnerableRole.role} · {twin.topVulnerableRole.player}
            </div>
          </div>
          <div className="rounded bg-black/45 border border-white/10 p-1.5">
            <div className="text-[8.5px] text-white/45">100-SERIES Bo5</div>
            <div className="text-sm font-black text-emerald-400">
              {twin.sim100BaselineWinRatePct}% → {twin.sim100SeriesWinRatePct}%
            </div>
          </div>
        </div>

        <div className="text-[10px] font-mono text-white/70">{twin.earlyObjectiveIdentity}</div>

        <div className="space-y-1">
          <div className="text-[9.5px] font-mono font-bold text-[#FDE68A] inline-flex items-center gap-1">
            <Flame className="w-3 h-3 text-rose-400" /> KRYPTONITE BAN SEQUENCE vs DIGITAL TWIN:
          </div>
          {twin.kryptoniteBans.map((kb) => (
            <div
              key={kb.champion}
              className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-black/40 border border-white/10 text-[10px] font-mono"
            >
              <span className="text-white/90 truncate">
                <strong className="text-rose-300">Ban {kb.champion}</strong> — {kb.reason}
              </span>
              <span className="text-emerald-300 font-bold shrink-0">+{kb.expectedBo5LiftPct}%</span>
            </div>
          ))}
        </div>
      </div>

      {/* Zero-Backend Shareable Stage Link */}
      <button
        onClick={onCopyShareLink}
        className="w-full py-2 px-3 rounded-lg bg-[#C8AA6E]/15 hover:bg-[#C8AA6E]/25 border border-[#C8AA6E]/50 text-[#FDE68A] font-mono text-[11px] font-bold inline-flex items-center justify-center gap-2 transition"
      >
        {linkCopied ? <Sparkles className="w-3.5 h-3.5 text-emerald-300" /> : <Share2 className="w-3.5 h-3.5" />}
        {linkCopied ? "COPIED ZERO-BACKEND STAGE URL (#cd=...)!" : "COPY SHAREABLE Bo5 STAGE LINK (#cd=...)"}
      </button>
    </div>
  );
};
