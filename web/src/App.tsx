import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Bot,
  ChevronRight,
  Cpu,
  Flame,
  Layers,
  Map as MapIcon,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  TrendingDown,
} from "lucide-react";
import {
  ROLES,
  type ChronoDraftIndex,
  type RoleKey,
  type TeamLoLDossier,
} from "./types";
import {
  evaluateBo5Trajectory,
  recommendFearlessActions,
  TOURNAMENT_DRAFT_STEPS,
} from "./utils/fearlessMdp";
import { solveFlexRoles } from "./utils/flexSolver";
import { predictOpponentAction, simulateBo5PoolDepletion } from "./utils/bo5Simulator";
import { getChampionPortraitUrl } from "./utils/ddragon";
import { RiftMacroCanvas } from "./components/RiftMacroCanvas";

type RightTab = "solver" | "pools" | "rift" | "proof";

function ChampAvatar({
  name,
  size = 40,
  burned = false,
  banned = false,
  goldRing = false,
}: {
  name: string;
  size?: number;
  burned?: boolean;
  banned?: boolean;
  goldRing?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div
      style={{ width: size, height: size }}
      className={`relative shrink-0 overflow-hidden rounded-[4px] bg-[#181C25] border ${
        goldRing
          ? "border-[#C8AA6E]"
          : banned
          ? "border-rose-500/50"
          : "border-[#2A303E]"
      }`}
    >
      {!failed ? (
        <img
          src={getChampionPortraitUrl(name)}
          alt={name}
          loading="lazy"
          onError={() => setFailed(true)}
          className={`w-full h-full object-cover scale-105 ${
            burned || banned ? "grayscale opacity-40" : ""
          }`}
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-[10px] font-mono font-bold text-[#94A3B8]">
          {name.slice(0, 3).toUpperCase()}
        </div>
      )}
      {banned && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
          <div className="w-[140%] h-[1.5px] bg-rose-500 -rotate-45" />
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [index, setIndex] = useState<ChronoDraftIndex | null>(null);
  const [blueTeamId, setBlueTeamId] = useState<string>("");
  const [redTeamId, setRedTeamId] = useState<string>("");
  const [teamCache, setTeamCache] = useState<Record<string, TeamLoLDossier>>({});
  const [error, setError] = useState<string | null>(null);

  // Bo5 Hard Fearless State
  const [gameNumber, setGameNumber] = useState<number>(1);
  const [blueScore, setBlueScore] = useState<number>(0);
  const [redScore, setRedScore] = useState<number>(0);
  const [burnedChamps, setBurnedChamps] = useState<string[]>([]);
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [blueBans, setBlueBans] = useState<string[]>([]);
  const [redBans, setRedBans] = useState<string[]>([]);
  const [bluePicks, setBluePicks] = useState<string[]>([]);
  const [redPicks, setRedPicks] = useState<string[]>([]);

  const [autoRedAi, setAutoRedAi] = useState<boolean>(true);
  const [lastAiNote, setLastAiNote] = useState<string | null>(null);
  const [champSearch, setChampSearch] = useState<string>("");
  const [roleFilter, setRoleFilter] = useState<RoleKey | "ALL">("ALL");
  const [rightTab, setRightTab] = useState<RightTab>("solver");
  const [riftFocus, setRiftFocus] = useState<"blue" | "red">("red");

  useEffect(() => {
    fetch("./data/index.json")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: ChronoDraftIndex) => {
        setIndex(data);
        const c9 = data.teams.find((t) => t.isCloud9) || data.teams[0];
        const opp =
          data.teams.find((t) => !t.isCloud9 && /gen\.g|flyquest|t1/i.test(t.name)) ||
          data.teams.find((t) => t.teamId !== c9?.teamId) ||
          data.teams[1];
        if (c9) setBlueTeamId(c9.teamId);
        if (opp) setRedTeamId(opp.teamId);
      })
      .catch((e) => setError(`Dataset load failed: ${String(e)}`));
  }, []);

  useEffect(() => {
    const loadIds = [blueTeamId, redTeamId].filter((id) => id && !teamCache[id]);
    if (loadIds.length === 0) return;
    Promise.all(
      loadIds.map((id) =>
        fetch(`./data/teams/${id}.json`)
          .then((r) => r.json())
          .then((d: TeamLoLDossier) => [id, d] as const)
      )
    )
      .then((entries) => {
        setTeamCache((prev) => {
          const next = { ...prev };
          for (const [id, d] of entries) next[id] = d;
          return next;
        });
      })
      .catch((e) => setError(String(e)));
  }, [blueTeamId, redTeamId, teamCache]);

  const blueTeam = blueTeamId ? teamCache[blueTeamId] || null : null;
  const redTeam = redTeamId ? teamCache[redTeamId] || null : null;

  const burnedSet = useMemo(() => new Set(burnedChamps), [burnedChamps]);
  const currentBansSet = useMemo(() => new Set([...blueBans, ...redBans]), [blueBans, redBans]);
  const unavailableSet = useMemo(
    () => new Set([...burnedChamps, ...blueBans, ...redBans, ...bluePicks, ...redPicks]),
    [burnedChamps, blueBans, redBans, bluePicks, redPicks]
  );

  const activeStep = stepIdx < TOURNAMENT_DRAFT_STEPS.length ? TOURNAMENT_DRAFT_STEPS[stepIdx] : null;

  const trajectory = useMemo(() => {
    if (!index || !blueTeam || !redTeam) return null;
    return evaluateBo5Trajectory(
      index,
      blueTeam,
      redTeam,
      gameNumber,
      blueScore,
      redScore,
      bluePicks,
      redPicks,
      burnedSet,
      currentBansSet
    );
  }, [index, blueTeam, redTeam, gameNumber, blueScore, redScore, bluePicks, redPicks, burnedSet, currentBansSet]);

  const recommendations = useMemo(() => {
    if (!index || !blueTeam || !redTeam || !activeStep) return [];
    return recommendFearlessActions(
      index,
      blueTeam,
      redTeam,
      activeStep,
      gameNumber,
      blueScore,
      redScore,
      bluePicks,
      redPicks,
      burnedSet,
      currentBansSet
    );
  }, [index, blueTeam, redTeam, activeStep, gameNumber, blueScore, redScore, bluePicks, redPicks, burnedSet, currentBansSet]);

  const depletionCurve = useMemo(() => {
    if (!index || !blueTeam || !redTeam) return [];
    return simulateBo5PoolDepletion(index, blueTeam, redTeam, gameNumber, burnedSet, [
      ...bluePicks,
      ...redPicks,
    ]);
  }, [index, blueTeam, redTeam, gameNumber, burnedSet, bluePicks, redPicks]);

  const blueFlex = useMemo(
    () => (index ? solveFlexRoles(bluePicks, index.champions, blueTeam) : null),
    [index, bluePicks, blueTeam]
  );
  const redFlex = useMemo(
    () => (index ? solveFlexRoles(redPicks, index.champions, redTeam) : null),
    [index, redPicks, redTeam]
  );

  const filteredChampions = useMemo(() => {
    if (!index) return [];
    const q = champSearch.trim().toLowerCase();
    return Object.values(index.champions)
      .filter((c) => {
        if (q && !c.name.toLowerCase().includes(q)) return false;
        if (roleFilter !== "ALL" && c.primaryRole !== roleFilter && (c.roles[roleFilter] ?? 0) < 0.15) return false;
        return true;
      })
      .sort((a, b) => {
        const aUnavail = unavailableSet.has(a.name) ? 1 : 0;
        const bUnavail = unavailableSet.has(b.name) ? 1 : 0;
        if (aUnavail !== bUnavail) return aUnavail - bUnavail;
        return b.presence - a.presence;
      });
  }, [index, champSearch, roleFilter, unavailableSet]);

  const applyDraftChoice = (cname: string) => {
    if (!activeStep || unavailableSet.has(cname)) return;
    if (activeStep.action === "ban") {
      if (activeStep.side === "blue") setBlueBans((p) => [...p, cname]);
      else setRedBans((p) => [...p, cname]);
    } else {
      if (activeStep.side === "blue") setBluePicks((p) => [...p, cname]);
      else setRedPicks((p) => [...p, cname]);
    }
    setStepIdx((s) => s + 1);
  };

  // Live AI Opponent Auto-Reply on Red turns when enabled
  useEffect(() => {
    if (!autoRedAi || !activeStep || activeStep.side !== "red" || !index || !blueTeam || !redTeam) return;
    const timer = window.setTimeout(() => {
      const pred = predictOpponentAction(
        index,
        blueTeam,
        redTeam,
        activeStep,
        gameNumber,
        blueScore,
        redScore,
        bluePicks,
        redPicks,
        burnedSet,
        currentBansSet
      );
      if (pred) {
        setLastAiNote(
          `${redTeam.name} AI ${activeStep.code} ${activeStep.action.toUpperCase()} ${pred.champion} — ${pred.rationale}`
        );
        applyDraftChoice(pred.champion);
      }
    }, 280);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRedAi, stepIdx, activeStep, index, blueTeam, redTeam, gameNumber]);

  const resetCurrentGame = () => {
    setStepIdx(0);
    setBlueBans([]);
    setRedBans([]);
    setBluePicks([]);
    setRedPicks([]);
    setLastAiNote(null);
  };

  const resetFullSeries = () => {
    setGameNumber(1);
    setBlueScore(0);
    setRedScore(0);
    setBurnedChamps([]);
    resetCurrentGame();
  };

  const advanceFearlessGame = (winner: "blue" | "red") => {
    if (gameNumber >= 5) return;
    setBurnedChamps((prev) => Array.from(new Set([...prev, ...bluePicks, ...redPicks])));
    setBlueScore((s) => (winner === "blue" ? Math.min(2, s + 1) : s));
    setRedScore((s) => (winner === "red" ? Math.min(2, s + 1) : s));
    setGameNumber((g) => Math.min(5, g + 1));
    resetCurrentGame();
  };

  const loadGame3PoisonPillScenario = () => {
    if (!index || !blueTeam || !redTeam) return;
    const top20 = Object.values(index.champions)
      .sort((a, b) => b.presence - a.presence)
      .slice(0, 20)
      .map((c) => c.name);
    const oppTop = ROLES.map((r) => redTeam.roster[r]?.pool[0]?.champion).filter(Boolean) as string[];
    const burned = top20.filter((c) => !oppTop.slice(0, 2).includes(c)).slice(0, 18);
    setGameNumber(3);
    setBlueScore(1);
    setRedScore(1);
    setBurnedChamps(burned);
    const avail = Object.values(index.champions)
      .map((c) => c.name)
      .filter((c) => !burned.includes(c) && !oppTop.includes(c));
    setBlueBans(avail.slice(0, 3));
    setRedBans(avail.slice(3, 6));
    setBluePicks([]);
    setRedPicks([]);
    setStepIdx(6);
    setLastAiNote(null);
    setRightTab("solver");
  };

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-rose-400 font-mono text-sm">
        {error}
      </div>
    );
  }

  if (!index || !blueTeam || !redTeam || !trajectory) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#0B0D11] text-[#94A3B8] font-mono text-xs">
        <Cpu className="w-6 h-6 text-[#C8AA6E] animate-spin" />
        Loading 1,697 Official GRID Pro LoL Matches...
      </div>
    );
  }

  const wf = index.walkforward;
  const blueGamePct = Math.round(trajectory.currentGameBlueWinProb * 100);
  const blueBo5Pct = Math.round(trajectory.bo5SeriesBlueWinProb * 100);

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0D11] text-[#E6E8EC]">
      {/* SINGLE CRISP 56PX BROADCAST HEADER */}
      <header className="sticky top-0 z-30 border-b border-[#1E232E] bg-[#0B0D11]/95 backdrop-blur">
        <div className="max-w-[1640px] mx-auto px-5 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-[4px] bg-[#C8AA6E] flex items-center justify-center font-mono text-xs font-black text-[#0B0D11]">
              CD
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-sm font-bold tracking-tight text-white">CHRONODRAFT</h1>
                <span className="text-[11px] text-[#7D8597] font-mono">
                  Bo5 HARD FEARLESS · {index.corpus.gamesCount.toLocaleString()} GRID GAMES
                </span>
              </div>
            </div>
          </div>

          {/* MATCHUP SELECTOR */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 bg-[#12151C] border border-[#222733] rounded-md px-2.5 py-1">
              <span className="w-2 h-2 rounded-full bg-[#3B82F6]" />
              <select
                value={blueTeamId}
                onChange={(e) => {
                  setBlueTeamId(e.target.value);
                  resetFullSeries();
                }}
                className="bg-transparent text-xs font-semibold text-white outline-none cursor-pointer"
              >
                {index.teams.map((t) => (
                  <option key={t.teamId} value={t.teamId} className="bg-[#12151C]">
                    {t.name} ({t.games}g)
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={() => {
                setBlueTeamId(redTeamId);
                setRedTeamId(blueTeamId);
                resetFullSeries();
              }}
              title="Swap Sides"
              className="p-1.5 rounded-md border border-[#222733] bg-[#12151C] text-[#94A3B8] hover:text-white transition"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center gap-2 bg-[#12151C] border border-[#222733] rounded-md px-2.5 py-1">
              <span className="w-2 h-2 rounded-full bg-[#E11D48]" />
              <select
                value={redTeamId}
                onChange={(e) => {
                  setRedTeamId(e.target.value);
                  resetFullSeries();
                }}
                className="bg-transparent text-xs font-semibold text-white outline-none cursor-pointer"
              >
                {index.teams.map((t) => (
                  <option key={t.teamId} value={t.teamId} className="bg-[#12151C]">
                    {t.name} ({t.games}g)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* COMPACT WORKBENCH CONTROLS */}
          <div className="flex items-center gap-2">
            <button
              onClick={loadGame3PoisonPillScenario}
              className="px-3 py-1.5 rounded-md bg-[#C8AA6E] text-[#0B0D11] text-xs font-bold hover:bg-[#D8BC82] transition"
            >
              Game 3 Pinch Demo
            </button>
            <button
              onClick={() => setAutoRedAi((v) => !v)}
              className={`px-2.5 py-1.5 rounded-md border text-xs font-mono flex items-center gap-1.5 transition ${
                autoRedAi
                  ? "border-[#C8AA6E]/60 bg-[#C8AA6E]/10 text-[#F0E6D2]"
                  : "border-[#222733] bg-[#12151C] text-[#8B93A7]"
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              Red AI: {autoRedAi ? "ON" : "OFF"}
            </button>
            <button
              onClick={resetFullSeries}
              title="Reset Series"
              className="p-1.5 rounded-md border border-[#222733] bg-[#12151C] text-[#8B93A7] hover:text-white transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* SERIES WIN-PROBABILITY TUG-OF-WAR RIBBON */}
      <div className="border-b border-[#1E232E] bg-[#0F1218]">
        <div className="max-w-[1640px] mx-auto px-5 py-2.5 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-[240px]">
            <span className="text-xs font-mono font-bold text-[#60A5FA] uppercase tracking-wider">
              {blueTeam.name}
            </span>
            <span className="text-lg font-mono font-bold text-white">{blueScore}</span>
            <span className="text-xs text-[#5B6375]">—</span>
            <span className="text-lg font-mono font-bold text-white">{redScore}</span>
            <span className="text-xs font-mono font-bold text-[#FB7185] uppercase tracking-wider">
              {redTeam.name}
            </span>
          </div>

          {/* DUAL EV BAR: GAME vs FULL Bo5 */}
          <div className="flex-1 max-w-2xl space-y-1">
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="text-[#94A3B8]">
                GAME {gameNumber} EV <strong className="text-[#60A5FA]">{blueGamePct}%</strong>
              </span>
              <span className="text-[#C8AA6E] font-semibold">
                {activeStep
                  ? `STEP ${activeStep.step}/20 · ${activeStep.code} (${activeStep.side.toUpperCase()} ${activeStep.action.toUpperCase()})`
                  : `GAME ${gameNumber} DRAFT COMPLETE`}
              </span>
              <span className="text-[#94A3B8]">
                Bo5 SERIES V(g,B) <strong className="text-white">{blueBo5Pct}%</strong>
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#242936] overflow-hidden flex">
              <div
                style={{ width: `${blueBo5Pct}%` }}
                className="bg-[#3B82F6] transition-all duration-300"
              />
              <div
                style={{ width: `${100 - blueBo5Pct}%` }}
                className="bg-[#E11D48] transition-all duration-300"
              />
            </div>
          </div>

          {/* GAME ADVANCE ACTIONS */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-[#7D8597]">
              LOCKED: <strong className="text-[#C8AA6E]">{burnedChamps.length}</strong>
            </span>
            <button
              onClick={() => advanceFearlessGame("blue")}
              disabled={gameNumber >= 5}
              className="px-2.5 py-1 rounded border border-[#3B82F6]/40 bg-[#3B82F6]/10 text-[11px] font-mono text-[#93C5FD] hover:bg-[#3B82F6]/20 disabled:opacity-30"
            >
              Blue Win G{gameNumber}
            </button>
            <button
              onClick={() => advanceFearlessGame("red")}
              disabled={gameNumber >= 5}
              className="px-2.5 py-1 rounded border border-[#E11D48]/40 bg-[#E11D48]/10 text-[11px] font-mono text-[#FDA4AF] hover:bg-[#E11D48]/20 disabled:opacity-30"
            >
              Red Win G{gameNumber}
            </button>
          </div>
        </div>
      </div>

      {/* MAIN 3-COLUMN EDITORIAL BROADCAST STAGE */}
      <main className="flex-1 max-w-[1640px] w-full mx-auto px-5 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* COL 1 (3): 5v5 BROADCAST DRAFT BOARD WITH REAL PORTRAITS */}
        <section className="lg:col-span-3 flex flex-col gap-3">
          {/* BANS ROW */}
          <div className="rounded-lg border border-[#1E232E] bg-[#12151C] p-3">
            <div className="flex items-center justify-between text-[10px] font-mono text-[#7D8597] mb-2">
              <span>BLUE BANS ({blueBans.length}/5)</span>
              <span>RED BANS ({redBans.length}/5)</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1">
                {[0, 1, 2, 3, 4].map((i) =>
                  blueBans[i] ? (
                    <ChampAvatar key={i} name={blueBans[i]} size={28} banned />
                  ) : (
                    <div
                      key={i}
                      className="w-7 h-7 rounded-[4px] border border-[#222733] bg-[#0B0D11]"
                    />
                  )
                )}
              </div>
              <div className="flex gap-1">
                {[0, 1, 2, 3, 4].map((i) =>
                  redBans[i] ? (
                    <ChampAvatar key={i} name={redBans[i]} size={28} banned />
                  ) : (
                    <div
                      key={i}
                      className="w-7 h-7 rounded-[4px] border border-[#222733] bg-[#0B0D11]"
                    />
                  )
                )}
              </div>
            </div>
          </div>

          {/* 5v5 PICK PLATES */}
          <div className="rounded-lg border border-[#1E232E] bg-[#12151C] p-3 flex-1 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-[10px] font-mono text-[#7D8597] pb-1 border-b border-[#1E232E]">
              <span>{blueTeam.name.toUpperCase()}</span>
              <span>FLEX ENTROPY {blueFlex?.flexAmbiguityBits ?? 0}b</span>
              <span>{redTeam.name.toUpperCase()}</span>
            </div>

            <div className="space-y-2 flex-1">
              {ROLES.map((role) => {
                const bChamp = blueFlex?.assignment[role];
                const rChamp = redFlex?.assignment[role];
                const bPlayer = blueTeam.roster[role]?.name || role;
                const rPlayer = redTeam.roster[role]?.name || role;

                return (
                  <div
                    key={role}
                    className="grid grid-cols-[1fr_34px_1fr] items-center gap-1.5 rounded-md bg-[#0E1117] border border-[#1D222D] p-1.5"
                  >
                    {/* Blue Side Slot */}
                    <div className="flex items-center gap-2 min-w-0">
                      {bChamp ? (
                        <ChampAvatar name={bChamp} size={34} />
                      ) : (
                        <div className="w-[34px] h-[34px] shrink-0 rounded-[4px] border border-dashed border-[#272D3B] bg-[#12151C]" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {bChamp || "—"}
                        </div>
                        <div className="text-[10px] font-mono text-[#60A5FA] truncate">
                          {bPlayer}
                        </div>
                      </div>
                    </div>

                    {/* Center Role Marker */}
                    <div className="text-center text-[10px] font-mono font-bold text-[#6E778B]">
                      {role}
                    </div>

                    {/* Red Side Slot */}
                    <div className="flex items-center justify-end gap-2 min-w-0 text-right">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {rChamp || "—"}
                        </div>
                        <div className="text-[10px] font-mono text-[#FB7185] truncate">
                          {rPlayer}
                        </div>
                      </div>
                      {rChamp ? (
                        <ChampAvatar name={rChamp} size={34} />
                      ) : (
                        <div className="w-[34px] h-[34px] shrink-0 rounded-[4px] border border-dashed border-[#272D3B] bg-[#12151C]" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* HARD FEARLESS LOCKED PORTRAIT TRAY */}
            <div className="pt-2 border-t border-[#1E232E]">
              <div className="flex items-center justify-between text-[10px] font-mono text-[#C8AA6E] mb-1.5">
                <span className="flex items-center gap-1">
                  <Flame className="w-3 h-3" /> HARD FEARLESS LOCKED ({burnedChamps.length})
                </span>
                <span className="text-[#6E778B]">G1–G{Math.max(1, gameNumber - 1)}</span>
              </div>
              {burnedChamps.length === 0 ? (
                <div className="text-[11px] text-[#6E778B] py-1">
                  No champions burned yet. Click <span className="text-[#C8AA6E]">Game 3 Pinch Demo</span> or advance games.
                </div>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {burnedChamps.map((c) => (
                    <div key={c} title={`${c} — Permanently Burned`}>
                      <ChampAvatar name={c} size={24} burned />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* COL 2 (5): VISUAL CHAMPION PORTRAIT GRID + G1->G5 POOL-DEPLETION WATERFALL */}
        <section className="lg:col-span-5 flex flex-col gap-3">
          {/* FILTER BAR */}
          <div className="rounded-lg border border-[#1E232E] bg-[#12151C] p-3 flex flex-col h-[505px]">
            <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[#1E232E]">
              <div className="flex items-center gap-1">
                {(["ALL", ...ROLES] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => setRoleFilter(r)}
                    className={`px-2.5 py-1 rounded text-[11px] font-mono font-semibold transition ${
                      roleFilter === r
                        ? "bg-[#E6E8EC] text-[#0B0D11]"
                        : "text-[#8B93A7] hover:text-white hover:bg-[#1A1F2B]"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <input
                value={champSearch}
                onChange={(e) => setChampSearch(e.target.value)}
                placeholder="Filter champion..."
                className="bg-[#0B0D11] border border-[#222733] rounded px-2.5 py-1 text-xs text-white placeholder-[#5B6375] outline-none focus:border-[#C8AA6E] w-40"
              />
            </div>

            {lastAiNote && (
              <div className="mb-2 px-2.5 py-1.5 rounded bg-[#181C25] border-l-2 border-[#E11D48] text-[11px] font-mono text-[#CBD5E1] flex items-center gap-2">
                <Bot className="w-3.5 h-3.5 text-[#FB7185] shrink-0" />
                <span className="truncate">{lastAiNote}</span>
              </div>
            )}

            {/* PORTRAIT GRID */}
            <div className="flex-1 overflow-y-auto grid grid-cols-3 sm:grid-cols-4 gap-2 content-start pr-1">
              {filteredChampions.slice(0, 72).map((c) => {
                const isBurned = burnedSet.has(c.name);
                const isBanned = currentBansSet.has(c.name);
                const isPicked = bluePicks.includes(c.name) || redPicks.includes(c.name);
                const disabled = isBurned || isBanned || isPicked || !activeStep;
                const topRec = recommendations.find((r) => r.champion === c.name);
                const isPoison = !disabled && Boolean(topRec?.isPoisonPill);

                return (
                  <button
                    key={c.name}
                    disabled={disabled}
                    onClick={() => applyDraftChoice(c.name)}
                    className={`group flex items-center gap-2 p-1.5 rounded-md border text-left transition ${
                      isBurned || isBanned || isPicked
                        ? "bg-[#0E1117] border-[#1A1F2B] opacity-40 cursor-not-allowed"
                        : isPoison
                        ? "bg-[#1A1711] border-[#C8AA6E] hover:bg-[#231F16]"
                        : "bg-[#151922] border-[#222733] hover:border-[#475569]"
                    }`}
                  >
                    <ChampAvatar
                      name={c.name}
                      size={36}
                      burned={isBurned}
                      banned={isBanned}
                      goldRing={isPoison}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11.5px] font-semibold text-white truncate">
                        {c.name}
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-mono text-[#7D8597]">
                        <span>{c.primaryRole}</span>
                        <span className={c.shrunkWinRate >= 0.51 ? "text-[#E6E8EC]" : ""}>
                          {Math.round(c.shrunkWinRate * 100)}%
                        </span>
                      </div>
                      {isPoison && (
                        <div className="text-[9px] font-mono font-bold text-[#C8AA6E] tracking-wide">
                          POISON PINCH
                        </div>
                      )}
                      {isBurned && (
                        <div className="text-[9px] font-mono text-[#7D8597]">BURNED</div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* GAME 1 -> GAME 5 POOL-DEPLETION TRAJECTORY CHART */}
          <div className="rounded-lg border border-[#1E232E] bg-[#12151C] p-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold text-[#F0E6D2]">
                <TrendingDown className="w-3.5 h-3.5 text-[#C8AA6E]" />
                Bo5 HARD FEARLESS POOL-DEPLETION LOOKAHEAD (G1 → G5)
              </div>
              <div className="flex items-center gap-3 text-[10px] font-mono text-[#8B93A7]">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-sm bg-[#3B82F6]" /> {blueTeam.name}
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-sm bg-[#E11D48]" /> {redTeam.name}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {depletionCurve.map((pt) => {
                const maxPool = Math.max(
                  1,
                  depletionCurve[0]?.blueComfortTotal ?? 40,
                  depletionCurve[0]?.redComfortTotal ?? 40
                );
                const bH = Math.max(10, Math.round((pt.blueComfortTotal / maxPool) * 52));
                const rH = Math.max(10, Math.round((pt.redComfortTotal / maxPool) * 52));
                const isCurrent = pt.game === gameNumber;
                return (
                  <div
                    key={pt.game}
                    className={`rounded-md p-2 border ${
                      isCurrent
                        ? "border-[#C8AA6E]/70 bg-[#181C25]"
                        : "border-[#1D222D] bg-[#0E1117]"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono mb-1.5">
                      <span className={isCurrent ? "text-[#C8AA6E] font-bold" : "text-[#8B93A7]"}>
                        G{pt.game}
                      </span>
                      <span className="text-[#5B6375]">{pt.burnedCount}B</span>
                    </div>
                    <div className="h-[54px] flex items-end justify-center gap-2">
                      <div className="flex flex-col items-center gap-0.5">
                        <span className="text-[9px] font-mono text-[#93C5FD]">
                          {pt.blueComfortTotal}
                        </span>
                        <div
                          style={{ height: bH }}
                          className="w-4 rounded-t-[2px] bg-[#3B82F6]/85"
                        />
                      </div>
                      <div className="flex flex-col items-center gap-0.5">
                        <span className="text-[9px] font-mono text-[#FDA4AF]">
                          {pt.redComfortTotal}
                        </span>
                        <div
                          style={{ height: rH }}
                          className="w-4 rounded-t-[2px] bg-[#E11D48]/85"
                        />
                      </div>
                    </div>
                    <div className="mt-1.5 text-center text-[9.5px] font-mono text-[#94A3B8]">
                      Win {Math.round(pt.projectedBlueWinProb * 100)}%
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* COL 3 (4): EDITORIAL TACTICAL DESK */}
        <section className="lg:col-span-4 flex flex-col rounded-lg border border-[#1E232E] bg-[#12151C] overflow-hidden h-[670px]">
          <div className="grid grid-cols-4 border-b border-[#1E232E] bg-[#0F1218] text-[11px] font-mono">
            {(
              [
                ["solver", "Bo5 Solver"],
                ["pools", "Pool Cliff"],
                ["rift", "Rift Macro"],
                ["proof", "70/30 Proof"],
              ] as const
            ).map(([id, lbl]) => (
              <button
                key={id}
                onClick={() => setRightTab(id)}
                className={`py-2.5 border-b-2 font-semibold transition ${
                  rightTab === id
                    ? "border-[#C8AA6E] text-white bg-[#151922]"
                    : "border-transparent text-[#7D8597] hover:text-[#CBD5E1]"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {rightTab === "solver" && (
              <>
                <div className="rounded-md border border-[#242936] bg-[#161A24] p-3">
                  <div className="text-[11px] font-mono font-bold text-[#C8AA6E] flex items-center gap-1.5 mb-1">
                    <Sparkles className="w-3.5 h-3.5" /> BACKWARD-INDUCTION Bo5 SOLVER
                  </div>
                  <p className="text-[11.5px] text-[#9BA3B4] leading-relaxed">
                    Ranks actions by full-series <strong className="text-white">ΔP(Win Bo5)</strong>{" "}
                    across Games {gameNumber}–5. Highlights <strong className="text-[#C8AA6E]">POISON PINCH</strong>{" "}
                    picks that collapse opponent pools before Game 4.
                  </p>
                </div>

                {activeStep ? (
                  <div className="space-y-2">
                    {recommendations.map((rec) => (
                      <button
                        key={rec.champion}
                        onClick={() => applyDraftChoice(rec.champion)}
                        className={`w-full text-left rounded-md border p-2.5 transition flex items-start gap-2.5 ${
                          rec.isPoisonPill
                            ? "border-[#C8AA6E]/75 bg-[#1B1811] hover:bg-[#231F16]"
                            : "border-[#222733] bg-[#151922] hover:border-[#475569]"
                        }`}
                      >
                        <ChampAvatar name={rec.champion} size={42} goldRing={rec.isPoisonPill} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs font-bold text-white truncate">
                                {rec.champion}
                              </span>
                              <span className="text-[10px] font-mono text-[#7D8597]">
                                {rec.role}
                              </span>
                              {rec.isPoisonPill && (
                                <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#C8AA6E] text-[#0B0D11]">
                                  POISON PINCH
                                </span>
                              )}
                            </div>
                            <span className="text-xs font-mono font-bold text-[#60A5FA] shrink-0">
                              {rec.bo5SeriesEVDeltaPct >= 0 ? "+" : ""}
                              {rec.bo5SeriesEVDeltaPct}% Bo5
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-[10px] font-mono text-[#8B93A7] mt-0.5">
                            <span>
                              G{gameNumber} EV: {rec.gameEVDeltaPct >= 0 ? "+" : ""}
                              {rec.gameEVDeltaPct}%
                            </span>
                            <span
                              className={
                                rec.starvationBonusPct > 0 ? "text-[#C8AA6E]" : "text-[#7D8597]"
                              }
                            >
                              Series Bonus: {rec.starvationBonusPct >= 0 ? "+" : ""}
                              {rec.starvationBonusPct}%
                            </span>
                          </div>
                          <div className="text-[11px] text-[#B4BCCB] mt-1 leading-snug">
                            {rec.reason}
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#5B6375] shrink-0 mt-1" />
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs font-mono text-[#C8AA6E] p-4 border border-[#C8AA6E]/35 rounded-md text-center bg-[#18150F]">
                    Game {gameNumber} locked. Select <strong>Blue Win G{gameNumber}</strong> or{" "}
                    <strong>Red Win G{gameNumber}</strong> above to burn all 10 picks into Game{" "}
                    {Math.min(5, gameNumber + 1)}.
                  </div>
                )}
              </>
            )}

            {rightTab === "pools" && (
              <div className="space-y-2.5">
                <div className="text-[11px] font-mono font-bold text-[#FB7185] flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5" /> {redTeam.name.toUpperCase()} POOL-COLLAPSE AUDIT
                </div>
                {trajectory.redPoolHealth.map((h) => (
                  <div
                    key={h.role}
                    className={`rounded-md border p-2.5 ${
                      h.starvationRisk === "CRITICAL"
                        ? "border-rose-500/60 bg-rose-950/20"
                        : h.starvationRisk === "STRAINED"
                        ? "border-[#C8AA6E]/50 bg-[#1B1811]"
                        : "border-[#222733] bg-[#151922]"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-mono font-bold text-white">
                        {h.role} · {h.playerName}
                      </span>
                      <span
                        className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                          h.starvationRisk === "CRITICAL"
                            ? "bg-rose-500/25 text-rose-200"
                            : h.starvationRisk === "STRAINED"
                            ? "bg-[#C8AA6E]/20 text-[#F0E6D2]"
                            : "bg-[#1E2533] text-[#94A3B8]"
                        }`}
                      >
                        {h.starvationRisk} · {h.remainingSChamps} LEFT
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {h.topRemaining.map((t) => (
                        <div
                          key={t.champion}
                          className="flex items-center gap-1.5 px-1.5 py-1 rounded bg-[#0E1117] border border-[#222733] text-[10.5px] font-mono"
                        >
                          <ChampAvatar name={t.champion} size={20} />
                          <span className="text-white">{t.champion}</span>
                          <span className="text-[#7D8597]">{t.games}g</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {rightTab === "rift" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono font-bold text-[#F0E6D2] flex items-center gap-1.5">
                    <MapIcon className="w-3.5 h-3.5 text-[#C8AA6E]" /> OFFICIAL RIFT 0–15M DNA
                  </span>
                  <div className="flex gap-1">
                    <button
                      onClick={() => setRiftFocus("blue")}
                      className={`px-2.5 py-1 rounded text-[10.5px] font-mono border transition ${
                        riftFocus === "blue"
                          ? "bg-[#3B82F6]/20 border-[#3B82F6] text-white"
                          : "bg-[#0E1117] border-[#222733] text-[#8B93A7]"
                      }`}
                    >
                      {blueTeam.name}
                    </button>
                    <button
                      onClick={() => setRiftFocus("red")}
                      className={`px-2.5 py-1 rounded text-[10.5px] font-mono border transition ${
                        riftFocus === "red"
                          ? "bg-[#E11D48]/20 border-[#E11D48] text-white"
                          : "bg-[#0E1117] border-[#222733] text-[#8B93A7]"
                      }`}
                    >
                      {redTeam.name}
                    </button>
                  </div>
                </div>
                <RiftMacroCanvas blueTeam={blueTeam} redTeam={redTeam} focusTeam={riftFocus} />
                {(() => {
                  const tm = riftFocus === "blue" ? blueTeam : redTeam;
                  return (
                    <div className="grid grid-cols-3 gap-2 font-mono text-center">
                      <div className="rounded bg-[#0E1117] border border-[#222733] p-2">
                        <div className="text-[9.5px] text-[#7D8597]">FIRST BLOOD</div>
                        <div className="text-sm font-bold text-white">
                          {Math.round(tm.macro.firstBloodRate * 100)}%
                        </div>
                      </div>
                      <div className="rounded bg-[#0E1117] border border-[#222733] p-2">
                        <div className="text-[9.5px] text-[#7D8597]">GRUB CONV WR</div>
                        <div className="text-sm font-bold text-[#C8AA6E]">
                          {Math.round(tm.macro.grubWinRate * 100)}%
                        </div>
                      </div>
                      <div className="rounded bg-[#0E1117] border border-[#222733] p-2">
                        <div className="text-[9.5px] text-[#7D8597]">FIRST TOWER</div>
                        <div className="text-sm font-bold text-white">
                          {Math.round(tm.macro.firstTowerRate * 100)}%
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {rightTab === "proof" && (
              <div className="space-y-3 font-mono">
                <div className="rounded-md border border-[#242936] bg-[#151922] p-3.5 space-y-3">
                  <div className="text-[11px] font-bold text-[#C8AA6E]">
                    STRICT 70/30 EXPANDING WALK-FORWARD BACKTEST
                  </div>
                  <p className="text-[11.5px] text-[#9BA3B4] font-sans leading-relaxed">
                    Strictly predicts game <span className="font-mono text-white">t</span> using only
                    historical GRID matches <span className="font-mono text-white">&lt; t</span>{" "}
                    across <strong>{wf.unseenFutureGames} unseen future games</strong> (zero leakage).
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded bg-[#0E1117] border border-[#222733] p-2.5">
                      <div className="text-[9.5px] text-[#7D8597]">NEXT-PICK TOP-5</div>
                      <div className="text-lg font-bold text-white">
                        {(wf.pickTop5Accuracy * 100).toFixed(1)}%
                      </div>
                      <div className="text-[10px] text-[#6E778B]">
                        vs {(wf.pickBaselineTop5Accuracy * 100).toFixed(1)}% role base
                      </div>
                    </div>
                    <div className="rounded bg-[#0E1117] border border-[#222733] p-2.5">
                      <div className="text-[9.5px] text-[#7D8597]">TARGET-BAN TOP-5</div>
                      <div className="text-lg font-bold text-[#C8AA6E]">
                        {(wf.banTop5Accuracy * 100).toFixed(1)}%
                      </div>
                      <div className="text-[10px] text-[#6E778B]">
                        vs {(wf.banBaselineTop5Accuracy * 100).toFixed(1)}% base (+50% lift)
                      </div>
                    </div>
                  </div>
                  <div className="rounded bg-[#0E1117] border border-[#222733] p-2.5 text-[11px] text-[#CBD5E1] flex items-center justify-between">
                    <span>
                      Brier <strong>{wf.draftWinBrier}</strong> vs {wf.naiveSidePriorBrier}
                    </span>
                    <span className="text-[#C8AA6E] font-bold">
                      +{wf.brierSkillScorePct}% BSS · {(wf.expectedCalibrationError * 100).toFixed(1)}% ECE
                    </span>
                  </div>
                </div>

                <div className="rounded-md border border-[#222733] bg-[#151922] p-3 text-[11px] space-y-1.5">
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#C8AA6E]" /> JETBRAINS IDE + MCP ENGINE
                  </div>
                  <p className="text-[#9BA3B4] font-sans leading-relaxed">
                    Ships runnable <code>mcp-server/server.mjs</code> (4 JSON-RPC 2.0 tools for
                    JetBrains AI Assistant / Junie), <code>qodana.yaml</code>,{" "}
                    <code>.idea/runConfigurations/</code>, 2-pass EM role canonicalizer, and
                    Zero-GRID-Leak GitHub Actions CI.
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
