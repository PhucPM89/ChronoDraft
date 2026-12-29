import React from "react";
import { ArrowLeftRight, Bot, FastForward, Flame, RotateCcw, Undo2 } from "lucide-react";
import { ROLES, type ChronoDraftIndex, type RoleKey, type TeamLoLDossier } from "../types";
import type { DraftStepDef } from "../utils/fearlessMdp";
import type { CompPhysicsReport } from "../utils/compPhysics";
import type { ExactEntropyReport } from "../utils/extinctionSim";
import { getChampionPortraitUrl, getChampionSplashUrl } from "../utils/ddragon";
import { exportWorldsBroadcastCardPng } from "../utils/broadcastCard";
import { BroadcastSlotCard, SmallBanIcon } from "./BroadcastSlotCard";

interface BroadcastTopStageProps {
  index: ChronoDraftIndex;
  heroChamp: string;
  blueTeamId: string;
  redTeamId: string;
  blueTeam: TeamLoLDossier;
  redTeam: TeamLoLDossier;
  blueScore: number;
  redScore: number;
  gameNumber: number;
  stepIdx: number;
  seriesOver: boolean;
  aiTurnLocked: boolean;
  activeStep: DraftStepDef | null;
  blueBans: string[];
  redBans: string[];
  blueAssignment: Partial<Record<RoleKey, string>>;
  redAssignment: Partial<Record<RoleKey, string>>;
  burnedChamps: string[];
  blueBo5Pct: number;
  blueGamePct: number;
  bo5BlueProb: number;
  stageClockLive: boolean;
  shotClockSec: number;
  autoRedAi: boolean;
  isProAuditTab: boolean;
  compPhysics: CompPhysicsReport | null;
  draftEntropy: ExactEntropyReport | null;
  onSelectBlueTeam: (id: string) => void;
  onSelectRedTeam: (id: string) => void;
  onSwapTeams: () => void;
  onToggleStageClock: () => void;
  onLoadPinchDemo: () => void;
  onOpenProAudit: () => void;
  onToggleRedAi: () => void;
  onAutoFinishGame: () => void;
  onUndoLastAction: () => void;
  onResetFullSeries: () => void;
  onAdvanceFearlessGame: (winner: "blue" | "red") => void;
}

export const BroadcastTopStage: React.FC<BroadcastTopStageProps> = ({
  index,
  heroChamp,
  blueTeamId,
  redTeamId,
  blueTeam,
  redTeam,
  blueScore,
  redScore,
  gameNumber,
  stepIdx,
  seriesOver,
  aiTurnLocked,
  activeStep,
  blueBans,
  redBans,
  blueAssignment,
  redAssignment,
  burnedChamps,
  blueBo5Pct,
  blueGamePct,
  bo5BlueProb,
  stageClockLive,
  shotClockSec,
  autoRedAi,
  isProAuditTab,
  compPhysics,
  draftEntropy,
  onSelectBlueTeam,
  onSelectRedTeam,
  onSwapTeams,
  onToggleStageClock,
  onLoadPinchDemo,
  onOpenProAudit,
  onToggleRedAi,
  onAutoFinishGame,
  onUndoLastAction,
  onResetFullSeries,
  onAdvanceFearlessGame,
}) => {
  const firstOpenBlue = ROLES.find((r) => !blueAssignment[r]);
  const firstOpenRed = ROLES.find((r) => !redAssignment[r]);

  return (
    <section className="relative overflow-hidden border-b border-white/10">
      {/* Atmospheric Champion Splash Art Backdrop */}
      <img
        src={getChampionSplashUrl(heroChamp)}
        alt=""
        className="absolute inset-0 w-full h-full object-cover object-center opacity-[0.17] scale-105 blur-[1.5px] pointer-events-none select-none transition-opacity duration-700"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#090B10]/80 via-[#090B10]/70 to-[#090B10]" />

      <div className="relative z-10 max-w-[1640px] mx-auto px-6 pt-3 pb-4">
        {/* MINIMAL FLOATING TOP NAV */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-3.5 mb-3.5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-[4px] bg-[#C8AA6E] flex items-center justify-center font-display text-sm font-black text-[#090B10]">
              CD
            </div>
            <span className="font-display text-xl font-extrabold tracking-wider text-white uppercase">
              CHRONO<span className="text-[#C8AA6E]">DRAFT</span>
            </span>
            <span className="hidden md:inline text-[11px] font-mono text-white/45">
              Bo5 HARD FEARLESS MARKOV · 1,697 GRID GAMES
            </span>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={blueTeamId}
              onChange={(e) => onSelectBlueTeam(e.target.value)}
              className="bg-black/45 border border-white/15 rounded px-3 py-1.5 text-xs font-semibold text-white outline-none hover:border-[#3B82F6] transition"
            >
              {index.teams.map((t) => (
                <option key={t.teamId} value={t.teamId} className="bg-[#0E1118]">
                  {t.name} ({t.games}g)
                </option>
              ))}
            </select>

            <button
              onClick={onSwapTeams}
              className="p-1.5 rounded bg-black/45 border border-white/15 text-white/60 hover:text-white transition"
              title="Swap Sides"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
            </button>

            <select
              value={redTeamId}
              onChange={(e) => onSelectRedTeam(e.target.value)}
              className="bg-black/45 border border-white/15 rounded px-3 py-1.5 text-xs font-semibold text-white outline-none hover:border-[#E11D48] transition"
            >
              {index.teams.map((t) => (
                <option key={t.teamId} value={t.teamId} className="bg-[#0E1118]">
                  {t.name} ({t.games}g)
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onToggleStageClock}
              className={`px-2.5 py-1.5 rounded border text-xs font-mono font-bold transition ${
                stageClockLive
                  ? shotClockSec <= 10
                    ? "bg-[#E11D48] border-[#E11D48] text-white animate-pulse"
                    : "bg-[#3B82F6] border-[#3B82F6] text-white"
                  : "bg-black/40 border-white/15 text-white/70 hover:text-white"
              }`}
              title="Toggle Worlds Stage 30s Shot-Clock & Live AI Caster Desk"
            >
              {stageClockLive ? `STAGE ${shotClockSec}s` : "Stage Clock"}
            </button>
            <button
              onClick={onLoadPinchDemo}
              className="px-3.5 py-1.5 rounded bg-[#C8AA6E] hover:bg-[#DEC183] text-[#090B10] font-display text-sm font-extrabold tracking-wider uppercase transition"
            >
              Game 3 Pinch Demo
            </button>
            <button
              onClick={onOpenProAudit}
              className={`px-3 py-1.5 rounded border text-xs font-mono font-bold transition ${
                isProAuditTab
                  ? "bg-[#00AEFF]/25 border-[#00AEFF] text-white"
                  : "bg-[#00AEFF]/10 border-[#00AEFF]/40 text-[#7AD6FF] hover:bg-[#00AEFF]/20"
              }`}
              title="Audit real 5-game Cloud9/LCK/LEC pro Fearless series & fork any turn"
            >
              Pro Bo5 Audit
            </button>
            <button
              onClick={onToggleRedAi}
              className={`px-2.5 py-1.5 rounded border text-xs font-mono flex items-center gap-1.5 transition ${
                autoRedAi
                  ? "bg-white/10 border-[#C8AA6E]/70 text-[#F0E6D2]"
                  : "bg-black/40 border-white/15 text-white/55"
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              Red AI {autoRedAi ? "ON" : "OFF"}
            </button>
            <button
              onClick={onAutoFinishGame}
              disabled={seriesOver || !activeStep}
              title="Auto-complete remaining bans & picks for this game"
              className="px-2.5 py-1.5 rounded bg-black/40 border border-white/15 text-xs font-mono text-white/75 hover:text-white disabled:opacity-30 inline-flex items-center gap-1 transition"
            >
              <FastForward className="w-3.5 h-3.5" /> Auto-Finish
            </button>
            <button
              onClick={onUndoLastAction}
              disabled={stepIdx === 0 || seriesOver}
              title="Undo last draft action (Ctrl+Z)"
              className="p-1.5 rounded bg-black/40 border border-white/15 text-white/70 hover:text-white disabled:opacity-30 transition"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() =>
                exportWorldsBroadcastCardPng({
                  blueTeam,
                  redTeam,
                  blueScore,
                  redScore,
                  gameNumber,
                  blueAssignment,
                  redAssignment,
                  blueBans,
                  redBans,
                  burnedCount: burnedChamps.length,
                  bo5BlueProb,
                  compPhysics,
                  entropy: draftEntropy,
                })
              }
              title="Export 1600×900 Worlds Broadcast Scout Card (.PNG)"
              className="px-2.5 py-1.5 rounded bg-black/40 border border-[#C8AA6E]/55 text-[#FDE68A] hover:bg-[#C8AA6E]/20 text-xs font-mono font-bold transition"
            >
              Card .PNG
            </button>
            <button
              onClick={onResetFullSeries}
              title="Reset Series"
              className="p-1.5 rounded bg-black/40 border border-white/15 text-white/60 hover:text-white transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* CENTER SCOREBOARD + 5v5 WORLDS BROADCAST CARD STAGE */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          {/* BLUE SIDE 5 VERTICAL LOADING ART CARDS */}
          <div className="lg:col-span-5 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-baseline gap-3">
                <span className="font-display text-2xl font-black tracking-wide uppercase text-white">
                  {blueTeam.name}
                </span>
                <span className="text-xs font-mono text-[#60A5FA]">
                  BLUE · {Math.round(blueTeam.blueWinRate * 100)}% WR
                </span>
              </div>
              <div className="flex items-center gap-1">
                {[0, 1, 2, 3, 4].map((i) => (
                  <SmallBanIcon key={i} name={blueBans[i]} />
                ))}
              </div>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {ROLES.map((role) => (
                <BroadcastSlotCard
                  key={role}
                  role={role}
                  playerName={blueTeam.roster[role]?.name || role}
                  champion={blueAssignment[role]}
                  side="blue"
                  isActiveTurn={Boolean(activeStep?.side === "blue" && activeStep.action === "pick" && role === firstOpenBlue)}
                />
              ))}
            </div>
          </div>

          {/* CENTER SERIES MARKOV CORE */}
          <div className="lg:col-span-2 flex flex-col items-center justify-between text-center py-1 px-2">
            <div className="text-[10.5px] font-mono tracking-[0.2em] text-[#C8AA6E] uppercase">
              GAME {gameNumber} OF 5
            </div>

            <div className="flex items-center gap-4 my-1.5">
              <span className="font-display text-5xl font-black text-[#60A5FA] leading-none">{blueScore}</span>
              <span className="font-display text-2xl font-bold text-white/25">—</span>
              <span className="font-display text-5xl font-black text-[#FB7185] leading-none">{redScore}</span>
            </div>

            <div
              className={`text-[11px] font-mono font-bold rounded px-2.5 py-1 mb-2.5 w-full border transition ${
                seriesOver
                  ? "text-[#FDE68A] bg-[#C8AA6E]/15 border-[#C8AA6E]/55"
                  : activeStep?.side === "blue"
                  ? "text-[#DBEAFE] bg-[#3B82F6]/20 border-[#60A5FA]/60 shadow-[0_0_16px_rgba(59,130,246,0.28)]"
                  : activeStep?.side === "red"
                  ? "text-[#FFE4E6] bg-[#E11D48]/20 border-[#FB7185]/60 shadow-[0_0_16px_rgba(225,29,72,0.28)]"
                  : "text-white bg-white/[0.06] border-white/15"
              }`}
            >
              {seriesOver
                ? `${blueScore >= 3 ? blueTeam.name : redTeam.name} WINS Bo5`
                : aiTurnLocked
                ? `RED AI THINKING (${activeStep?.code})...`
                : activeStep
                ? `${activeStep.code} · ${activeStep.side.toUpperCase()} ${activeStep.action.toUpperCase()}`
                : "DRAFT LOCKED"}
            </div>

            {/* Bo5 vs Single-Game EV Split + Hard Fearless Extinction Gauge */}
            <div className="w-full space-y-1.5">
              <div className="flex justify-between text-[10.5px] font-mono">
                <span className="text-white/55">Bo5 SERIES</span>
                <span className="text-white font-bold">
                  {blueBo5Pct}% / {100 - blueBo5Pct}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden flex shadow-inner">
                <div style={{ width: `${blueBo5Pct}%` }} className="bg-gradient-to-r from-[#2563EB] to-[#60A5FA] transition-all duration-300" />
                <div style={{ width: `${100 - blueBo5Pct}%` }} className="bg-gradient-to-r from-[#FB7185] to-[#E11D48] transition-all duration-300" />
              </div>
              <div className="flex justify-between text-[10px] font-mono">
                <span className="text-white/55">G{gameNumber} EV {blueGamePct}%</span>
                <span
                  className={
                    burnedChamps.length >= 25
                      ? "text-[#FB7185] font-bold"
                      : burnedChamps.length >= 12
                      ? "text-[#FBBF24] font-bold"
                      : "text-[#C8AA6E]"
                  }
                >
                  🔥 {burnedChamps.length}/40 BURNED
                </span>
              </div>
              <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, (burnedChamps.length / 40) * 100)}%` }}
                  className={`h-full transition-all duration-500 ${
                    burnedChamps.length >= 25
                      ? "bg-[#E11D48]"
                      : burnedChamps.length >= 12
                      ? "bg-[#F59E0B]"
                      : "bg-[#C8AA6E]"
                  }`}
                />
              </div>
            </div>

            <div className="flex gap-1.5 mt-2.5 w-full">
              <button
                onClick={() => onAdvanceFearlessGame("blue")}
                disabled={seriesOver}
                className="flex-1 py-1 rounded bg-[#3B82F6]/20 hover:bg-[#3B82F6]/35 text-[10.5px] font-mono font-bold text-[#93C5FD] transition disabled:opacity-30"
              >
                +B G{gameNumber}
              </button>
              <button
                onClick={() => onAdvanceFearlessGame("red")}
                disabled={seriesOver}
                className="flex-1 py-1 rounded bg-[#E11D48]/20 hover:bg-[#E11D48]/35 text-[10.5px] font-mono font-bold text-[#FDA4AF] transition disabled:opacity-30"
              >
                +R G{gameNumber}
              </button>
            </div>
          </div>

          {/* RED SIDE 5 VERTICAL LOADING ART CARDS */}
          <div className="lg:col-span-5 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1">
                {[0, 1, 2, 3, 4].map((i) => (
                  <SmallBanIcon key={i} name={redBans[i]} />
                ))}
              </div>
              <div className="flex items-baseline gap-3">
                <span className="text-xs font-mono text-[#FB7185]">
                  {Math.round(redTeam.redWinRate * 100)}% WR · RED
                </span>
                <span className="font-display text-2xl font-black tracking-wide uppercase text-white">
                  {redTeam.name}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {ROLES.map((role) => (
                <BroadcastSlotCard
                  key={role}
                  role={role}
                  playerName={redTeam.roster[role]?.name || role}
                  champion={redAssignment[role]}
                  side="red"
                  isActiveTurn={Boolean(activeStep?.side === "red" && activeStep.action === "pick" && role === firstOpenRed)}
                />
              ))}
            </div>
          </div>
        </div>

        {/* WORLDS STAGE LIVE CASTER TELEPROMPTER */}
        {stageClockLive && compPhysics && (
          <div className="mt-2.5 px-3 py-1.5 rounded bg-[#C8AA6E]/12 border-l-2 border-[#C8AA6E] flex items-center justify-between gap-3 text-xs font-mono text-[#FDE68A]">
            <span className="truncate">🎙️ {compPhysics.casterLine}</span>
            <span className="shrink-0 font-bold text-white">⏱ {shotClockSec}s</span>
          </div>
        )}

        {/* COMPACT FEARLESS LOCKED STRIP */}
        {burnedChamps.length > 0 && (
          <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center gap-3 overflow-x-auto">
            <span className="text-[10.5px] font-mono font-bold text-[#C8AA6E] shrink-0 flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5" /> FEARLESS LOCKED ({burnedChamps.length})
            </span>
            <div className="flex items-center gap-1.5">
              {burnedChamps.map((c) => (
                <img
                  key={c}
                  src={getChampionPortraitUrl(c)}
                  alt={c}
                  title={`${c} — Burned in earlier games`}
                  className="w-6 h-6 rounded-[3px] object-cover grayscale opacity-55 border border-white/10"
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
