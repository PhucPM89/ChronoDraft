import React from "react";
import { Flame, Skull, Sparkles, Lock, GitCompare, RotateCcw } from "lucide-react";
import type { ExactEntropyReport, FullBo5ExtinctionReport } from "../utils/extinctionSim";
import type { ButterflyCausalPick, ButterflySurgeryReport } from "../utils/butterflySurgery";
import { getChampionPortraitUrl } from "../utils/ddragon";

interface ExtinctionPanelProps {
  entropy: ExactEntropyReport | null;
  sim: FullBo5ExtinctionReport | null;
  butterfly: ButterflySurgeryReport | null;
  activeSurgery: ButterflyCausalPick | null;
  onApplySurgery: (pick: ButterflyCausalPick) => void;
  onResetSurgery: () => void;
  blueName: string;
  redName: string;
}

export const ExtinctionPanel: React.FC<ExtinctionPanelProps> = ({
  entropy,
  sim,
  butterfly,
  activeSurgery,
  onApplySurgery,
  onResetSurgery,
  blueName,
  redName,
}) => {
  if (!sim || !entropy) {
    return (
      <div className="py-12 text-center text-xs font-mono text-white/40">
        Simulating Full 100-Step Bo5 Hard Fearless Extinction…
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 1. SHANNON FLEX-ENTROPY INFORMATION WARFARE */}
      <div className="pb-3 border-b border-white/10">
        <div className="flex items-center justify-between mb-2">
          <span className="flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-white/80">
            <Sparkles className="w-3.5 h-3.5 text-[#C8AA6E]" />
            Shannon Flex-Entropy Info Warfare (5!=120 Permutations)
          </span>
          <span className="text-[10px] font-mono text-[#C8AA6E]">
            +{entropy.blindCounterRegretTaxPct}% Blind Counter Tax
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <div className="text-[10px] font-mono text-white/45 uppercase">{blueName} Entropy</div>
            <div className="font-display text-2xl font-black text-[#60A5FA] leading-tight">
              {entropy.blueEntropyBits.toFixed(2)} <span className="text-xs font-mono text-white/45">bits</span>
            </div>
          </div>
          <div>
            <div className="text-[10px] font-mono text-white/45 uppercase">{redName} Entropy</div>
            <div className="font-display text-2xl font-black text-[#FB7185] leading-tight">
              {entropy.redEntropyBits.toFixed(2)} <span className="text-xs font-mono text-white/45">bits</span>
            </div>
          </div>
          <div>
            <div className="text-[10px] font-mono text-white/45 uppercase">Info Edge</div>
            <div
              className={`font-display text-2xl font-black leading-tight ${
                entropy.entropyAdvantageBits >= 0 ? "text-[#C8AA6E]" : "text-white/70"
              }`}
            >
              {entropy.entropyAdvantageBits >= 0 ? "+" : ""}
              {entropy.entropyAdvantageBits.toFixed(2)}b
            </div>
          </div>
        </div>

        {entropy.topAmbiguousChamps.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-2">
            {entropy.topAmbiguousChamps.map((fc) => (
              <span
                key={fc.champion}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#C8AA6E]/12 border border-[#C8AA6E]/35 text-[10px] font-mono text-[#FDE68A]"
              >
                <Lock className="w-2.5 h-2.5" />
                {fc.champion}: {fc.plausibleRoles.join("/")}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 2. COUNTERFACTUAL BUTTERFLY-EFFECT TIMELINE SURGERY (v6) */}
      {butterfly && butterfly.causalPicks.length > 0 && (
        <div className="pb-3 border-b border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-white/80">
              <GitCompare className="w-3.5 h-3.5 text-[#C8AA6E]" />
              Butterfly-Effect Causal Timeline Surgery
            </span>
            {activeSurgery ? (
              <button
                onClick={onResetSurgery}
                className="inline-flex items-center gap-1 text-[10px] font-mono text-[#C8AA6E] hover:underline"
              >
                <RotateCcw className="w-3 h-3" /> Restore Baseline
              </button>
            ) : (
              <span className="text-[10px] font-mono text-white/40">Click swap to rewrite Bo5</span>
            )}
          </div>

          <div className="space-y-1.5">
            {butterfly.causalPicks.slice(0, 3).map((cp) => {
              const isActive =
                activeSurgery &&
                activeSurgery.gameNumber === cp.gameNumber &&
                activeSurgery.slotIdx === cp.slotIdx &&
                activeSurgery.counterfactualChamp === cp.counterfactualChamp;
              return (
                <button
                  key={`${cp.gameNumber}-${cp.slotIdx}-${cp.counterfactualChamp}`}
                  onClick={() => onApplySurgery(cp)}
                  className={`w-full text-left px-2.5 py-1.5 rounded transition flex items-center justify-between gap-2 ${
                    isActive
                      ? "bg-[#C8AA6E]/20 border-l-2 border-[#C8AA6E]"
                      : "bg-white/[0.03] hover:bg-white/[0.07] border-l-2 border-transparent"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 text-[11px] font-mono">
                    <span className="text-white/45 shrink-0">G{cp.gameNumber}</span>
                    <img
                      src={getChampionPortraitUrl(cp.originalChamp)}
                      alt={cp.originalChamp}
                      className="w-5 h-5 rounded-[3px] object-cover grayscale opacity-70"
                    />
                    <span className="text-white/60 line-through truncate">{cp.originalChamp}</span>
                    <span className="text-[#C8AA6E]">→</span>
                    <img
                      src={getChampionPortraitUrl(cp.counterfactualChamp)}
                      alt={cp.counterfactualChamp}
                      className="w-5 h-5 rounded-[3px] object-cover border border-[#C8AA6E]/60"
                    />
                    <span className="text-white font-bold truncate">{cp.counterfactualChamp}</span>
                  </div>
                  <div className="text-right shrink-0 font-mono text-[10.5px]">
                    <span className={cp.causalBo5SwingPct >= 0 ? "text-[#10B981] font-bold" : "text-[#FB7185]"}>
                      {cp.causalBo5SwingPct >= 0 ? "+" : ""}
                      {cp.causalBo5SwingPct}% Bo5
                    </span>
                    <span className="text-white/45 ml-1.5">({cp.newScore})</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. FULL 100-STEP Bo5 EXTINCTION SUMMARY */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-white/80">
            <Skull className="w-3.5 h-3.5 text-[#FB7185]" />
            Full 100-Step Bo5 Extinction War-Room ({sim.finalBlueScore}–{sim.finalRedScore})
          </span>
          <span className="text-[10px] font-mono text-white/50">
            {sim.totalChampsRemoved} champs burned/banned
          </span>
        </div>

        {sim.firstExtinctionAlert && (
          <div className="mb-2.5 px-2.5 py-1.5 rounded bg-[#E11D48]/15 border-l-2 border-[#E11D48] text-[11px] font-mono text-[#FDA4AF]">
            ⚡ CHECKMATE: {sim.firstExtinctionAlert}
          </div>
        )}

        {/* Per-Player Comfort Pool Extinction Heatmap (G1..Gn) */}
        <div className="grid grid-cols-2 gap-3 mb-3">
          {(
            [
              [blueName, sim.bluePlayers, "text-[#60A5FA]"],
              [redName, sim.redPlayers, "text-[#FB7185]"],
            ] as const
          ).map(([tname, players, col]) => (
            <div key={tname} className="space-y-1">
              <div className={`text-[10px] font-mono font-bold uppercase ${col}`}>{tname} Comfort Left</div>
              {players.map((pl) => (
                <div key={pl.role} className="flex items-center justify-between text-[10.5px] font-mono">
                  <span className="text-white/75 truncate pr-1">
                    {pl.role} · {pl.playerName}
                  </span>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {pl.comfortLeftByGame.map((cnt, idx) => (
                      <span
                        key={idx}
                        title={`After Game ${idx + 1}: ${cnt}/${pl.comfortTotal} comfort picks left`}
                        className={`w-5 h-4 rounded-[2px] flex items-center justify-center text-[9px] font-bold ${
                          cnt === 0
                            ? "bg-[#E11D48] text-white"
                            : cnt <= 2
                            ? "bg-[#C8AA6E]/80 text-[#090B10]"
                            : "bg-white/10 text-white/80"
                        }`}
                      >
                        {cnt}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>

        {/* Simulated Game-by-Game Drafts G1..Gn */}
        <div className="space-y-1.5">
          {sim.games.map((gm) => (
            <div
              key={gm.gameNumber}
              className="px-2.5 py-2 rounded bg-white/[0.03] border border-white/[0.07] space-y-1.5"
            >
              <div className="flex items-center justify-between text-[10.5px] font-mono">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <Flame className="w-3 h-3 text-[#C8AA6E]" />
                  GAME {gm.gameNumber}
                  <span className={gm.winner === "blue" ? "text-[#60A5FA]" : "text-[#FB7185]"}>
                    {gm.winner === "blue" ? `${blueName} W` : `${redName} W`} ({gm.blueScoreAfter}–{gm.redScoreAfter})
                  </span>
                </span>
                <span className="text-white/45">
                  Blue EV {Math.round(gm.blueWinProb * 100)}% · {gm.burnedTotalAfter} burned
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {gm.bluePicks.map((c) => (
                    <img
                      key={c}
                      src={getChampionPortraitUrl(c)}
                      alt={c}
                      title={`${blueName}: ${c}`}
                      className="w-6 h-6 rounded-[3px] object-cover border border-[#3B82F6]/50"
                    />
                  ))}
                </div>
                <span className="text-[9px] font-mono text-white/30">VS</span>
                <div className="flex items-center gap-1">
                  {gm.redPicks.map((c) => (
                    <img
                      key={c}
                      src={getChampionPortraitUrl(c)}
                      alt={c}
                      title={`${redName}: ${c}`}
                      className="w-6 h-6 rounded-[3px] object-cover border border-[#E11D48]/50"
                    />
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
