import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  CheckCircle2,
  Cpu,
  Flame,
  Layers,
  Map as MapIcon,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Zap,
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
import { RiftMacroCanvas } from "./components/RiftMacroCanvas";

type RightTab = "poison" | "pools" | "rift" | "backtest";

export default function App() {
  const [index, setIndex] = useState<ChronoDraftIndex | null>(null);
  const [blueTeamId, setBlueTeamId] = useState<string>("");
  const [redTeamId, setRedTeamId] = useState<string>("");
  const [teamCache, setTeamCache] = useState<Record<string, TeamLoLDossier>>({});
  const [error, setError] = useState<string | null>(null);

  // Bo5 Hard Fearless Series State
  const [gameNumber, setGameNumber] = useState<number>(1);
  const [blueScore, setBlueScore] = useState<number>(0);
  const [redScore, setRedScore] = useState<number>(0);
  const [burnedChamps, setBurnedChamps] = useState<string[]>([]);
  const [stepIdx, setStepIdx] = useState<number>(0); // 0..20
  const [blueBans, setBlueBans] = useState<string[]>([]);
  const [redBans, setRedBans] = useState<string[]>([]);
  const [bluePicks, setBluePicks] = useState<string[]>([]);
  const [redPicks, setRedPicks] = useState<string[]>([]);

  const [champSearch, setChampSearch] = useState<string>("");
  const [roleFilter, setRoleFilter] = useState<RoleKey | "ALL">("ALL");
  const [rightTab, setRightTab] = useState<RightTab>("poison");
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
        const opp = data.teams.find((t) => !t.isCloud9 && /flyquest|liquid|t1|gen/i.test(t.name)) || data.teams.find((t) => t.teamId !== c9?.teamId) || data.teams[1];
        if (c9) setBlueTeamId(c9.teamId);
        if (opp) setRedTeamId(opp.teamId);
      })
      .catch((e) => setError(`Failed to load ChronoDraft dataset: ${String(e)}`));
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
      index, blueTeam, redTeam, gameNumber, blueScore, redScore, bluePicks, redPicks, burnedSet, currentBansSet
    );
  }, [index, blueTeam, redTeam, gameNumber, blueScore, redScore, bluePicks, redPicks, burnedSet, currentBansSet]);

  const recommendations = useMemo(() => {
    if (!index || !blueTeam || !redTeam || !activeStep) return [];
    return recommendFearlessActions(
      index, blueTeam, redTeam, activeStep, gameNumber, blueScore, redScore, bluePicks, redPicks, burnedSet, currentBansSet
    );
  }, [index, blueTeam, redTeam, activeStep, gameNumber, blueScore, redScore, bluePicks, redPicks, burnedSet, currentBansSet]);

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
      .sort((a, b) => b.presence - a.presence);
  }, [index, champSearch, roleFilter]);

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

  const resetCurrentGame = () => {
    setStepIdx(0);
    setBlueBans([]);
    setRedBans([]);
    setBluePicks([]);
    setRedPicks([]);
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
    const nextBlue = winner === "blue" ? Math.min(2, blueScore + 1) : blueScore;
    const nextRed = winner === "red" ? Math.min(2, redScore + 1) : redScore;
    setBurnedChamps((prev) => Array.from(new Set([...prev, ...bluePicks, ...redPicks])));
    setBlueScore(nextBlue);
    setRedScore(nextRed);
    setGameNumber((g) => Math.min(5, g + 1));
    resetCurrentGame();
  };

  // 1-Click Scenario: Jump straight into Game 3 Hard Fearless (20 burned champions + B1 Poison-Pill turn!)
  const loadGame3PoisonPillScenario = () => {
    if (!index || !blueTeam || !redTeam) return;
    const top20 = Object.values(index.champions)
      .sort((a, b) => b.presence - a.presence)
      .slice(0, 20)
      .map((c) => c.name);
    // Keep opponent's top-2 comfort picks unburned so Poison-Pill detector shines live!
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
    setStepIdx(6); // Exact B1 Pick turn!
    setRightTab("poison");
  };

  if (error) {
    return <div className="min-h-screen flex items-center justify-center p-6 text-rose-300 font-mono text-sm">{error}</div>;
  }

  if (!index || !blueTeam || !redTeam || !trajectory) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#060a14] text-slate-300 font-mono text-xs">
        <Cpu className="w-8 h-8 text-sky-400 animate-spin" />
        Loading ChronoDraft 1,697-Game Official GRID Bo5 Markov Engine...
      </div>
    );
  }

  const wf = index.walkforward;

  return (
    <div className="min-h-screen flex flex-col bg-[#060a14] text-slate-100">
      {/* HEADER */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#060a14]/95 backdrop-blur-md">
        <div className="max-w-[1640px] mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-sky-400 to-violet-500 flex items-center justify-center shadow-lg shadow-sky-500/20">
              <Swords className="w-5 h-5 text-slate-950 stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-black tracking-tight text-white">
                  Chrono<span className="text-sky-400">Draft</span>
                </h1>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/40">
                  Bo5 HARD FEARLESS MARKOV
                </span>
                <button
                  onClick={() => setRightTab("backtest")}
                  className="hidden sm:inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/35"
                >
                  <CheckCircle2 className="w-3 h-3" />
                  {(wf.pickTop5Accuracy * 100).toFixed(1)}% Top-5 Pick · {wf.unseenFutureGames} Unseen Games
                </button>
              </div>
              <div className="text-[10.5px] font-mono text-slate-400">
                {index.corpus.seriesCount} GRID LoL series · {index.corpus.gamesCount} official games · {index.corpus.teamsInCatalog} teams · {index.corpus.championsCount} champions
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-mono font-bold text-sky-400">BLUE</span>
            <select
              value={blueTeamId}
              onChange={(e) => { setBlueTeamId(e.target.value); resetFullSeries(); }}
              className="bg-slate-900 border border-sky-500/50 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white"
            >
              {index.teams.map((t) => (
                <option key={t.teamId} value={t.teamId}>
                  {t.name} ({t.games}g · {Math.round(t.winRate * 100)}% WR)
                </option>
              ))}
            </select>

            <button
              onClick={() => {
                const prevB = blueTeamId;
                setBlueTeamId(redTeamId);
                setRedTeamId(prevB);
              }}
              className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 hover:border-sky-400 text-slate-300"
              title="Swap Blue / Red sides"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
            </button>

            <span className="text-[10px] font-mono font-bold text-rose-400">RED</span>
            <select
              value={redTeamId}
              onChange={(e) => { setRedTeamId(e.target.value); resetFullSeries(); }}
              className="bg-slate-900 border border-rose-500/50 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white"
            >
              {index.teams.map((t) => (
                <option key={t.teamId} value={t.teamId}>
                  {t.name} ({t.games}g · {Math.round(t.winRate * 100)}% WR)
                </option>
              ))}
            </select>

            <button
              onClick={resetFullSeries}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 hover:border-rose-400 text-xs font-mono text-slate-300 inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Bo5
            </button>
          </div>
        </div>

        {/* 1-CLICK JUDGE SCENARIO STRIP */}
        <div className="border-t border-slate-800/70 bg-slate-950/65">
          <div className="max-w-[1640px] mx-auto px-4 py-1.5 flex items-center gap-2 overflow-x-auto">
            <span className="text-[10px] font-mono font-bold text-amber-300 inline-flex items-center gap-1 shrink-0">
              <Zap className="w-3 h-3" /> 1-CLICK FEARLESS SCENARIOS:
            </span>
            <button
              onClick={loadGame3PoisonPillScenario}
              className="px-2.5 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/60 text-amber-200 text-[11px] font-mono font-bold whitespace-nowrap"
            >
              ☠ Game 3 (1-1) Poison-Pill Pinch (18 Burned)
            </button>
            <button
              onClick={() => setRightTab("pools")}
              className="px-2.5 py-1 rounded-md bg-slate-900 hover:border-rose-400 border border-slate-800 text-slate-300 text-[11px] font-mono whitespace-nowrap"
            >
              🔥 Role Pool-Collapse Matrix
            </button>
            <button
              onClick={() => setRightTab("rift")}
              className="px-2.5 py-1 rounded-md bg-slate-900 hover:border-sky-400 border border-slate-800 text-slate-300 text-[11px] font-mono whitespace-nowrap"
            >
              🗺 14-Min Rift Jungle & Grubs DNA
            </button>
            <button
              onClick={() => setRightTab("backtest")}
              className="px-2.5 py-1 rounded-md bg-slate-900 hover:border-emerald-400 border border-slate-800 text-slate-300 text-[11px] font-mono whitespace-nowrap"
            >
              📊 70/30 Unseen Walk-Forward Proof
            </button>
          </div>
        </div>
      </header>

      {/* MAIN 3-COLUMN BO5 WAR ROOM */}
      <main className="flex-1 max-w-[1640px] w-full mx-auto px-4 py-3.5 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* LEFT COLUMN (3): BO5 MARKOV SERIES VALUE + BLUE/RED DRAFT SLOTS */}
        <section className="lg:col-span-3 flex flex-col gap-3">
          {/* Bo5 Series Value Function Card */}
          <div className="rounded-xl border border-violet-500/40 bg-violet-500/5 p-3 space-y-2.5">
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span className="font-bold text-violet-300">GAME {gameNumber} OF 5 · HARD FEARLESS</span>
              <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 font-bold">
                <span className="text-sky-400">{blueScore}</span> – <span className="text-rose-400">{redScore}</span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 font-mono">
              <div className="rounded-lg bg-slate-950/80 border border-sky-500/30 p-2">
                <div className="text-[9.5px] text-slate-400">GAME {gameNumber} BLUE WIN</div>
                <div className="text-base font-black text-sky-300">
                  {(trajectory.currentGameBlueWinProb * 100).toFixed(1)}%
                </div>
                <div className="text-[9.5px] text-slate-500">Single-game EV</div>
              </div>
              <div className="rounded-lg bg-slate-950/80 border border-emerald-500/40 p-2">
                <div className="text-[9.5px] text-slate-400">Bo5 SERIES V(g,B)</div>
                <div className="text-base font-black text-emerald-300">
                  {(trajectory.bo5SeriesBlueWinProb * 100).toFixed(1)}%
                </div>
                <div className="text-[9.5px] text-slate-400">
                  G{Math.min(5, gameNumber + 1)}-5 proj: {(trajectory.futureProjectedBlueWinProb * 100).toFixed(0)}%
                </div>
              </div>
            </div>

            {/* Burned Fearless Champions Counter */}
            <div className="text-[10.5px] font-mono bg-slate-950/75 border border-slate-800 rounded-lg p-2">
              <div className="flex items-center justify-between text-amber-300 font-bold mb-1">
                <span className="flex items-center gap-1"><Flame className="w-3 h-3" /> FEARLESS LOCKED ({burnedChamps.length})</span>
                {gameNumber < 5 && (
                  <span className="flex gap-1">
                    <button
                      onClick={() => advanceFearlessGame("blue")}
                      className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 hover:bg-sky-500/35 text-[9.5px]"
                    >
                      +B Win G{gameNumber}
                    </button>
                    <button
                      onClick={() => advanceFearlessGame("red")}
                      className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 hover:bg-rose-500/35 text-[9.5px]"
                    >
                      +R Win G{gameNumber}
                    </button>
                  </span>
                )}
              </div>
              {burnedChamps.length === 0 ? (
                <div className="text-slate-500 text-[10px]">Game 1 — 0 champions burned yet.</div>
              ) : (
                <div className="flex flex-wrap gap-1 max-h-16 overflow-y-auto">
                  {burnedChamps.map((c) => (
                    <span key={c} className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-200 text-[9.5px] line-through">
                      {c}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Active Draft Board (Blue vs Red Picks & Bans + Flex Disambiguation) */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3 space-y-2.5 flex-1">
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="font-bold text-white">20-STEP TOURNAMENT BOARD</span>
              {activeStep ? (
                <span className={`px-2 py-0.5 rounded font-bold ${activeStep.side === "blue" ? "bg-sky-500/20 text-sky-300" : "bg-rose-500/20 text-rose-300"}`}>
                  STEP {activeStep.step}/20 · {activeStep.code} ({activeStep.action.toUpperCase()})
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">DRAFT LOCKED</span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <div className="text-[10px] font-mono font-bold text-sky-400 truncate">{blueTeam.name} (BLUE)</div>
                <div className="text-[9.5px] font-mono text-slate-500">Bans: {blueBans.join(", ") || "—"}</div>
                {ROLES.map((r, i) => {
                  const assigned = blueFlex?.assignment[r];
                  return (
                    <div key={r} className="px-2 py-1 rounded bg-slate-900 border border-sky-500/25 flex items-center justify-between text-[11px] font-mono">
                      <span className="text-sky-400 text-[9.5px]">{r}</span>
                      <span className={assigned ? "text-white font-semibold" : "text-slate-600"}>
                        {assigned || (bluePicks[i] ? "..." : "—")}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-1">
                <div className="text-[10px] font-mono font-bold text-rose-400 truncate">{redTeam.name} (RED)</div>
                <div className="text-[9.5px] font-mono text-slate-500">Bans: {redBans.join(", ") || "—"}</div>
                {ROLES.map((r, i) => {
                  const assigned = redFlex?.assignment[r];
                  return (
                    <div key={r} className="px-2 py-1 rounded bg-slate-900 border border-rose-500/25 flex items-center justify-between text-[11px] font-mono">
                      <span className="text-rose-400 text-[9.5px]">{r}</span>
                      <span className={assigned ? "text-white font-semibold" : "text-slate-600"}>
                        {assigned || (redPicks[i] ? "..." : "—")}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {blueFlex && blueFlex.flexAmbiguityBits > 0 && (
              <div className="text-[10px] font-mono text-sky-300 bg-sky-500/10 border border-sky-500/25 rounded px-2 py-1">
                Flex Entropy: <strong>{blueFlex.flexAmbiguityBits} bits</strong> ({blueFlex.flexChampions.join(", ") || "locked"})
              </div>
            )}
          </div>
        </section>

        {/* CENTER COLUMN (5): LEGAL CHAMPION PICKER GRID (ZERO ILLEGAL FEARLESS PICKS POSSIBLE!) */}
        <section className="lg:col-span-5 flex flex-col rounded-xl border border-slate-800/90 bg-slate-950/75 p-3.5 gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {(["ALL", ...ROLES] as const).map((rf) => (
                <button
                  key={rf}
                  onClick={() => setRoleFilter(rf)}
                  className={`px-2 py-1 rounded text-[10.5px] font-mono border transition ${
                    roleFilter === rf ? "bg-sky-500/25 border-sky-400 text-sky-200 font-bold" : "bg-slate-900 border-slate-800 text-slate-400"
                  }`}
                >
                  {rf}
                </button>
              ))}
            </div>
            <input
              value={champSearch}
              onChange={(e) => setChampSearch(e.target.value)}
              placeholder="Search champion..."
              className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs font-mono text-white w-44"
            />
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 overflow-y-auto max-h-[600px] pr-1">
            {filteredChampions.map((c) => {
              const isBurned = burnedSet.has(c.name);
              const isBanned = currentBansSet.has(c.name);
              const isPicked = bluePicks.includes(c.name) || redPicks.includes(c.name);
              const disabled = isBurned || isBanned || isPicked || !activeStep;
              const topRec = recommendations.find((r) => r.champion === c.name);

              return (
                <button
                  key={c.name}
                  disabled={disabled}
                  onClick={() => applyDraftChoice(c.name)}
                  className={`text-left rounded-lg border p-2 transition relative ${
                    isBurned
                      ? "bg-amber-950/25 border-amber-500/20 opacity-45 cursor-not-allowed"
                      : isBanned || isPicked
                      ? "bg-slate-950 border-slate-800 opacity-35 cursor-not-allowed"
                      : topRec?.isPoisonPill
                      ? "bg-amber-500/15 border-amber-400/70 hover:bg-amber-500/25"
                      : "bg-slate-900/75 border-slate-800 hover:border-sky-400/70 hover:bg-slate-900"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-white truncate">{c.name}</span>
                    <span className="text-[9px] font-mono text-slate-400">{c.primaryRole}</span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono mt-1">
                    <span className="text-sky-300">{Math.round(c.presence * 100)}%P</span>
                    <span className={c.shrunkWinRate >= 0.51 ? "text-emerald-400" : "text-slate-400"}>
                      {Math.round(c.shrunkWinRate * 100)}%W
                    </span>
                  </div>
                  {isBurned && (
                    <div className="text-[8.5px] font-mono text-amber-400 font-bold mt-0.5">FEARLESS BURNED</div>
                  )}
                  {!disabled && topRec?.isPoisonPill && (
                    <div className="text-[8.5px] font-mono text-amber-300 font-bold mt-0.5">☠ POISON-PILL</div>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* RIGHT COLUMN (4): POISON-PILL SOLVER · POOL COLLAPSE · RIFT MACRO · WALK-FORWARD */}
        <section className="lg:col-span-4 flex flex-col rounded-xl border border-slate-800/90 bg-slate-950/75 overflow-hidden h-[700px]">
          <div className="grid grid-cols-4 border-b border-slate-800 bg-slate-900/60 text-[10.5px] font-mono font-bold">
            {(
              [
                ["poison", "Bo5 Solver"],
                ["pools", "Pool Cliff"],
                ["rift", "Rift Macro"],
                ["backtest", "70/30 Proof"],
              ] as const
            ).map(([id, lbl]) => (
              <button
                key={id}
                onClick={() => setRightTab(id)}
                className={`py-2.5 border-b-2 transition ${
                  rightTab === id ? "border-sky-400 text-sky-300 bg-sky-500/10" : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {rightTab === "poison" && (
              <>
                <div className="rounded-lg border border-amber-500/35 bg-amber-500/5 p-3">
                  <div className="text-[11px] font-mono font-bold text-amber-300 flex items-center gap-1.5 mb-1">
                    <Sparkles className="w-3.5 h-3.5" /> MULTI-GAME Bo5 MARKOV & POISON-PILL SOLVER
                  </div>
                  <p className="text-[11px] text-slate-300 leading-snug">
                    Unlike greedy single-game draft advisors, ChronoDraft optimizes <strong>ΔP(Win Bo5 Series)</strong> across Games {gameNumber}–5 — exposing picks that permanently starve opponent pools before Game 4!
                  </p>
                </div>

                {activeStep ? (
                  <div className="space-y-2">
                    {recommendations.map((rec) => (
                      <button
                        key={rec.champion}
                        onClick={() => applyDraftChoice(rec.champion)}
                        className={`w-full text-left rounded-lg border p-2.5 transition ${
                          rec.isPoisonPill
                            ? "border-amber-400/60 bg-amber-500/10 hover:bg-amber-500/20"
                            : "border-slate-800 bg-slate-900/70 hover:border-sky-400/60"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-bold text-white flex items-center gap-1.5">
                            {rec.isPoisonPill && <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-black">☠ POISON-PILL</span>}
                            {rec.champion} <span className="text-slate-400 font-mono text-[10px]">({rec.role})</span>
                          </span>
                          <span className="text-xs font-mono font-bold text-emerald-300">
                            {rec.bo5SeriesEVDeltaPct >= 0 ? "+" : ""}{rec.bo5SeriesEVDeltaPct}% Bo5
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-[10px] font-mono text-slate-400 mb-1">
                          <span>G{gameNumber} Δ: {rec.gameEVDeltaPct >= 0 ? "+" : ""}{rec.gameEVDeltaPct}%</span>
                          <span className={rec.starvationBonusPct >= 0 ? "text-amber-300" : "text-slate-400"}>
                            Starvation Bonus: {rec.starvationBonusPct >= 0 ? "+" : ""}{rec.starvationBonusPct}%
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300">{rec.reason}</div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs font-mono text-emerald-300 p-4 border border-emerald-500/30 rounded-lg text-center">
                    Game {gameNumber} draft complete! Click <strong>+B Win</strong> or <strong>+R Win</strong> on the left to permanently burn all 10 picks into Hard Fearless Game {Math.min(5, gameNumber + 1)}.
                  </div>
                )}
              </>
            )}

            {rightTab === "pools" && (
              <div className="space-y-3">
                <div className="text-[11px] font-mono font-bold text-rose-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" /> {redTeam.name} (RED) FEARLESS POOL-COLLAPSE AUDIT
                </div>
                {trajectory.redPoolHealth.map((h) => (
                  <div
                    key={h.role}
                    className={`rounded-lg border p-2.5 text-xs font-mono ${
                      h.starvationRisk === "CRITICAL"
                        ? "border-rose-500/50 bg-rose-500/10"
                        : h.starvationRisk === "STRAINED"
                        ? "border-amber-500/40 bg-amber-500/5"
                        : "border-slate-800 bg-slate-900/60"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-white">
                        {h.role} · {h.playerName}
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                          h.starvationRisk === "CRITICAL"
                            ? "bg-rose-500/25 text-rose-200"
                            : h.starvationRisk === "STRAINED"
                            ? "bg-amber-500/20 text-amber-200"
                            : "bg-emerald-500/15 text-emerald-300"
                        }`}
                      >
                        {h.starvationRisk} ({h.remainingSChamps} comfort left)
                      </span>
                    </div>
                    <div className="text-[10.5px] text-slate-300">
                      Top Remaining: {h.topRemaining.map((t) => `${t.champion} (${t.games}g)`).join(" · ") || "NONE — FORCED OFF-META!"}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {rightTab === "rift" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono font-bold text-sky-300 flex items-center gap-1.5">
                    <MapIcon className="w-3.5 h-3.5" /> 14-MIN SUMMONER&apos;S RIFT MACRO
                  </span>
                  <div className="flex gap-1">
                    <button
                      onClick={() => setRiftFocus("blue")}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono border ${riftFocus === "blue" ? "bg-sky-500/25 border-sky-400 text-sky-200" : "bg-slate-900 border-slate-800 text-slate-400"}`}
                    >
                      {blueTeam.name}
                    </button>
                    <button
                      onClick={() => setRiftFocus("red")}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono border ${riftFocus === "red" ? "bg-rose-500/25 border-rose-400 text-rose-200" : "bg-slate-900 border-slate-800 text-slate-400"}`}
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
                      <div className="rounded bg-slate-900 border border-slate-800 p-2">
                        <div className="text-[9.5px] text-slate-400">FIRST BLOOD</div>
                        <div className="text-xs font-bold text-emerald-300">{Math.round(tm.macro.firstBloodRate * 100)}%</div>
                      </div>
                      <div className="rounded bg-slate-900 border border-slate-800 p-2">
                        <div className="text-[9.5px] text-slate-400">GRUB CONV WR</div>
                        <div className="text-xs font-bold text-violet-300">{Math.round(tm.macro.grubWinRate * 100)}%</div>
                      </div>
                      <div className="rounded bg-slate-900 border border-slate-800 p-2">
                        <div className="text-[9.5px] text-slate-400">FIRST TOWER</div>
                        <div className="text-xs font-bold text-amber-300">{Math.round(tm.macro.firstTowerRate * 100)}%</div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {rightTab === "backtest" && (
              <div className="space-y-3 font-mono">
                <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/5 p-3 space-y-2">
                  <div className="text-[11px] font-bold text-emerald-300 flex items-center gap-1.5">
                    <BarChart3 className="w-3.5 h-3.5" /> STRICT 70/30 CHRONOLOGICAL WALK-FORWARD
                  </div>
                  <p className="text-[11px] text-slate-300 font-sans leading-snug">
                    Trained strictly on the earliest <strong>{wf.trainGames}</strong> GRID pro LoL games and evaluated out-of-sample on the latest <strong>{wf.unseenFutureGames} unseen future games</strong> (zero future leakage).
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded bg-slate-950/80 border border-slate-800 p-2">
                      <div className="text-[9.5px] text-slate-400">NEXT-PICK TOP-5 ACC</div>
                      <div className="text-base font-black text-emerald-300">{(wf.pickTop5Accuracy * 100).toFixed(1)}%</div>
                      <div className="text-[9.5px] text-slate-500">vs {(wf.pickBaselineTop5Accuracy * 100).toFixed(1)}% meta base</div>
                    </div>
                    <div className="rounded bg-slate-950/80 border border-slate-800 p-2">
                      <div className="text-[9.5px] text-slate-400">TARGET-BAN TOP-5</div>
                      <div className="text-base font-black text-sky-300">{(wf.banTop5Accuracy * 100).toFixed(1)}%</div>
                      <div className="text-[9.5px] text-slate-500">vs {(wf.banBaselineTop5Accuracy * 100).toFixed(1)}% global base</div>
                    </div>
                  </div>
                  <div className="text-[10.5px] text-slate-300 bg-slate-950/75 border border-slate-800 rounded p-2">
                    Draft Outcome Brier: <strong>{wf.draftWinBrier}</strong> vs Naive Side Prior {wf.naiveSidePriorBrier} ·{" "}
                    <strong className="text-emerald-300">ECE {(wf.expectedCalibrationError * 100).toFixed(1)}%</strong>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-[11px] space-y-1">
                  <div className="font-bold text-sky-300 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5" /> JETBRAINS IDE + MCP PROVENANCE
                  </div>
                  <div className="text-slate-300 font-sans">
                    Includes runnable <code>mcp-server/server.mjs</code> (4 JSON-RPC tools for JetBrains AI/Junie), <code>qodana.yaml</code>, <code>.idea/runConfigurations/</code>, Pytest + Vitest + Zero-GRID-Leak CI.
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
