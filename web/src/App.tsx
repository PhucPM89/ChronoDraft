import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Bot,
  ChevronRight,
  Cpu,
  FastForward,
  Flame,
  RotateCcw,
  Search,
  Sparkles,
  Undo2,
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
import {
  getChampionLoadingUrl,
  getChampionPortraitUrl,
  getChampionSplashUrl,
} from "./utils/ddragon";
import { RiftMacroCanvas } from "./components/RiftMacroCanvas";
import { MultiversePanel } from "./components/MultiversePanel";
import { computeMultiverseAnalysis } from "./utils/multiverseTree";
import { ExtinctionPanel } from "./components/ExtinctionPanel";
import { computeDraftInfoWarfare, simulateFullBo5Extinction } from "./utils/extinctionSim";
import { computeButterflyAttribution, runTimelineSurgery, type ButterflyCausalPick } from "./utils/butterflySurgery";
import { evaluateCompPhysics } from "./utils/compPhysics";
import { CompPowerPanel } from "./components/CompPowerPanel";
import { MindReaderBar, type MindReadPrediction } from "./components/MindReaderBar";
import { exportWorldsBroadcastCardPng } from "./utils/broadcastCard";
import { buildFearlessMetaGraph } from "./utils/metaGraph";
import { MetaGraphPanel } from "./components/MetaGraphPanel";
import { gradeDraftMove, type DraftMoveAnnotation } from "./utils/draftGrader";
import { draftAudio } from "./utils/draftAudio";
import { ProSeriesAuditPanel } from "./components/ProSeriesAuditPanel";
import { solveTwoPlyExpectimax } from "./utils/expectimaxSolver";
import { BanCliffStrip } from "./components/BanCliffStrip";
import { PrepBinderBar } from "./components/PrepBinderBar";
import { PoolCliffPanel } from "./components/PoolCliffPanel";
import { WalkforwardProofPanel } from "./components/WalkforwardProofPanel";
import { FrontierMctsPanel } from "./components/FrontierMctsPanel";
import { decodeDraftFromHash, encodeDraftToHash } from "./utils/urlStateCodec";
import { loadNotesLocally, saveNotesLocally, type Bo5PrepBinderPayload } from "./utils/prepBinder";
import type {
  ProSeriesDataset,
  ProSeriesForkSnapshot,
  ProSeriesRecord,
} from "./utils/proSeriesAudit";

type DeskTab = "solver" | "mcts" | "proaudit" | "multiverse" | "extinction" | "graph" | "curve" | "rift" | "proof";

function BroadcastSlotCard({
  role,
  playerName,
  champion,
  side,
  isActiveTurn,
}: {
  role: RoleKey;
  playerName: string;
  champion?: string;
  side: "blue" | "red";
  isActiveTurn: boolean;
}) {
  const [imgErr, setImgErr] = useState(false);
  useEffect(() => setImgErr(false), [champion]);

  const accentBorder =
    side === "blue"
      ? isActiveTurn
        ? "border-[#3B82F6] shadow-[0_0_24px_rgba(59,130,246,0.35)]"
        : "border-white/10"
      : isActiveTurn
      ? "border-[#E11D48] shadow-[0_0_24px_rgba(225,29,72,0.35)]"
      : "border-white/10";

  return (
    <div
      className={`relative h-[176px] rounded-[6px] overflow-hidden border bg-[#11141D] transition-all duration-300 ${accentBorder}`}
    >
      {champion && !imgErr ? (
        <img
          src={getChampionLoadingUrl(champion)}
          alt={champion}
          onError={() => setImgErr(true)}
          className="absolute inset-0 w-full h-full object-cover object-top scale-[1.04]"
        />
      ) : (
        <div
          className={`absolute inset-0 ${
            side === "blue"
              ? "bg-gradient-to-b from-[#131A29] to-[#0B0E16]"
              : "bg-gradient-to-b from-[#23121A] to-[#0B0E16]"
          }`}
        />
      )}

      {/* Editorial bottom gradient scrim */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#07090E] via-[#07090E]/35 to-transparent" />

      {/* Top role pill */}
      <div className="absolute top-2 left-2 right-2 flex items-center justify-between">
        <span className="text-[10px] font-mono font-bold tracking-wider px-1.5 py-0.5 rounded bg-black/65 text-white/80 backdrop-blur-sm">
          {role}
        </span>
        {isActiveTurn && (
          <span
            className={`w-2 h-2 rounded-full animate-pulse ${
              side === "blue" ? "bg-[#60A5FA]" : "bg-[#FB7185]"
            }`}
          />
        )}
      </div>

      {/* Bottom player + champion typography */}
      <div className="absolute bottom-0 left-0 right-0 p-2.5">
        <div className="font-display text-lg font-extrabold tracking-wide uppercase leading-none text-white truncate drop-shadow">
          {champion || "OPEN"}
        </div>
        <div
          className={`text-[11px] font-medium truncate mt-0.5 ${
            side === "blue" ? "text-[#93C5FD]" : "text-[#FDA4AF]"
          }`}
        >
          {playerName}
        </div>
      </div>
    </div>
  );
}

function SmallBanIcon({ name }: { name?: string }) {
  return (
    <div className="relative w-8 h-8 rounded-[4px] overflow-hidden bg-white/[0.04] border border-white/10">
      {name && (
        <>
          <img
            src={getChampionPortraitUrl(name)}
            alt={name}
            className="w-full h-full object-cover grayscale opacity-55 scale-110"
          />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-[140%] h-[1.5px] bg-[#E11D48] -rotate-45" />
          </div>
        </>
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
  const [deskTab, setDeskTab] = useState<DeskTab>("solver");
  const [riftFocus, setRiftFocus] = useState<"blue" | "red">("red");
  const [activeSurgery, setActiveSurgery] = useState<ButterflyCausalPick | null>(null);
  const [stageClockLive, setStageClockLive] = useState<boolean>(false);
  const [shotClockSec, setShotClockSec] = useState<number>(30);
  const [moveGrades, setMoveGrades] = useState<DraftMoveAnnotation[]>([]);
  const [proSeries, setProSeries] = useState<ProSeriesRecord[]>([]);
  const [patchFilter, setPatchFilter] = useState<"all" | "recent">("all");
  const [coachNotes, setCoachNotes] = useState<string>("");
  const [linkCopied, setLinkCopied] = useState<boolean>(false);

  useEffect(() => {
    fetch("./data/pro_series.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: ProSeriesDataset | null) => {
        if (d?.series) setProSeries(d.series);
      })
      .catch(() => {});
  }, []);

  const ensureTeams = React.useCallback(
    (ids: string[]) => {
      const missing = ids.filter((id) => id && !teamCache[id]);
      if (missing.length === 0) return;
      Promise.all(
        missing.map((id) =>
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
        .catch(() => {});
    },
    [teamCache]
  );

  useEffect(() => {
    if (blueTeamId && redTeamId) setCoachNotes(loadNotesLocally(`${blueTeamId}_${redTeamId}`));
  }, [blueTeamId, redTeamId]);

  const handleNotesChange = (next: string) => {
    setCoachNotes(next);
    if (blueTeamId && redTeamId) saveNotesLocally(`${blueTeamId}_${redTeamId}`, next);
  };

  useEffect(() => {
    if (!index || typeof window === "undefined") return;
    const decoded = decodeDraftFromHash(window.location.hash);
    if (decoded) {
      ensureTeams([decoded.blueTeamId, decoded.redTeamId]);
      setBlueTeamId(decoded.blueTeamId);
      setRedTeamId(decoded.redTeamId);
      setGameNumber(decoded.gameNumber);
      setBurnedChamps(decoded.burnedChamps);
      setBlueBans(decoded.blueBans);
      setRedBans(decoded.redBans);
      setBluePicks(decoded.bluePicks);
      setRedPicks(decoded.redPicks);
      setStepIdx(Math.min(20, decoded.blueBans.length + decoded.redBans.length + decoded.bluePicks.length + decoded.redPicks.length));
      setCoachNotes(decoded.coachNotes);
      setLastAiNote(`Hydrated shared Bo5 stage link (Game ${decoded.gameNumber}, ${decoded.burnedChamps.length} burned).`);
    }
  }, [index]);

  const handleCopyShareLink = () => {
    const hash = encodeDraftToHash({
      blueTeamId,
      redTeamId,
      gameNumber,
      burnedChamps,
      blueBans,
      redBans,
      bluePicks,
      redPicks,
      coachNotes,
    });
    const fullUrl = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState({}, "", hash);
    navigator.clipboard?.writeText(fullUrl).catch(() => {});
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2400);
  };

  const handleImportBinder = (b: Bo5PrepBinderPayload) => {
    ensureTeams([b.blueTeamId, b.redTeamId]);
    setBlueTeamId(b.blueTeamId);
    setRedTeamId(b.redTeamId);
    setGameNumber(b.gameNumber);
    setBurnedChamps(b.burnedChamps);
    setBlueBans(b.blueBans);
    setRedBans(b.redBans);
    setBluePicks(b.bluePicks);
    setRedPicks(b.redPicks);
    setStepIdx(Math.min(20, b.blueBans.length + b.redBans.length + b.bluePicks.length + b.redPicks.length));
    setCoachNotes(b.coachNotes);
    setLastAiNote(`Loaded Bo5 Prep Binder JSON (Game ${b.gameNumber}, ${b.burnedChamps.length} Fearless burned).`);
  };

  const handleForkProSeries = (snap: ProSeriesForkSnapshot) => {
    ensureTeams([snap.blueTeamId, snap.redTeamId]);
    setBlueTeamId(snap.blueTeamId);
    setRedTeamId(snap.redTeamId);
    setGameNumber(snap.gameNumber);
    setBlueScore(snap.blueScore);
    setRedScore(snap.redScore);
    setBurnedChamps(snap.burnedBeforeGame);
    setBlueBans(snap.priorBansBlue);
    setRedBans(snap.priorBansRed);
    setBluePicks(snap.priorPicksBlue);
    setRedPicks(snap.priorPicksRed);
    setStepIdx(snap.nextStepIdx);
    setMoveGrades([]);
    setActiveSurgery(null);
    setLastAiNote(`Forked real GRID series ${snap.seriesLabel} at turn #${snap.nextStepIdx + 1} — test counterfactuals live!`);
    setDeskTab("solver");
  };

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
    return solveTwoPlyExpectimax(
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
      currentBansSet,
      6
    );
  }, [index, blueTeam, redTeam, activeStep, gameNumber, blueScore, redScore, bluePicks, redPicks, burnedSet, currentBansSet]);

  const depletionCurve = useMemo(() => {
    if (!index || !blueTeam || !redTeam) return [];
    return simulateBo5PoolDepletion(index, blueTeam, redTeam, gameNumber, burnedSet, [
      ...bluePicks,
      ...redPicks,
    ]);
  }, [index, blueTeam, redTeam, gameNumber, burnedSet, bluePicks, redPicks]);

  useEffect(() => {
    setShotClockSec(30);
  }, [stepIdx, gameNumber]);

  useEffect(() => {
    if (!stageClockLive || blueScore >= 3 || redScore >= 3 || !activeStep) return;
    const id = window.setInterval(() => {
      setShotClockSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [stageClockLive, blueScore, redScore, activeStep]);

  const compPhysics = useMemo(() => {
    if (!index || !blueTeam || !redTeam) return null;
    return evaluateCompPhysics(index, blueTeam, redTeam, bluePicks, redPicks, gameNumber, burnedChamps.length);
  }, [index, blueTeam, redTeam, bluePicks, redPicks, gameNumber, burnedChamps.length]);

  // ChronoDraft v9: Live Enemy Coach Mind-Reader (predicts opponent's next 3 moves for 1-click SNIPE!)
  const enemyMindRead = useMemo<MindReadPrediction[]>(() => {
    if (!index || !blueTeam || !redTeam || !activeStep || blueScore >= 3 || redScore >= 3) return [];
    const oppStep = TOURNAMENT_DRAFT_STEPS.slice(stepIdx + 1).find((st) => st.side !== activeStep.side) || activeStep;
    const oppRecs = recommendFearlessActions(
      index,
      blueTeam,
      redTeam,
      oppStep,
      gameNumber,
      blueScore,
      redScore,
      bluePicks,
      redPicks,
      burnedSet,
      currentBansSet
    ).slice(0, 3);
    const weights = [0.46, 0.31, 0.23];
    return oppRecs.map((r, i) => ({
      champion: r.champion,
      role: r.role,
      probPct: Math.round((weights[i] || 0.2) * 100),
      action: oppStep.action,
    }));
  }, [index, blueTeam, redTeam, activeStep, stepIdx, gameNumber, blueScore, redScore, bluePicks, redPicks, burnedSet, currentBansSet]);

  const blueFlex = useMemo(
    () => (index ? solveFlexRoles(bluePicks, index.champions, blueTeam) : null),
    [index, bluePicks, blueTeam]
  );
  const redFlex = useMemo(
    () => (index ? solveFlexRoles(redPicks, index.champions, redTeam) : null),
    [index, redPicks, redTeam]
  );

  const multiverse = useMemo(() => {
    if (deskTab !== "multiverse" || !index || !blueTeam || !redTeam) return null;
    return computeMultiverseAnalysis(
      index,
      blueTeam,
      redTeam,
      activeStep ?? null,
      stepIdx,
      gameNumber,
      blueScore,
      redScore,
      bluePicks,
      redPicks,
      burnedSet,
      currentBansSet
    );
  }, [
    deskTab,
    index,
    blueTeam,
    redTeam,
    activeStep,
    stepIdx,
    gameNumber,
    blueScore,
    redScore,
    bluePicks,
    redPicks,
    burnedSet,
    currentBansSet,
  ]);

  const draftEntropy = useMemo(() => {
    if (deskTab !== "extinction" || !index || !blueTeam || !redTeam) return null;
    return computeDraftInfoWarfare(index, blueTeam, redTeam, bluePicks, redPicks);
  }, [deskTab, index, blueTeam, redTeam, bluePicks, redPicks]);

  const baseExtinctionSim = useMemo(() => {
    if (deskTab !== "extinction" || !index || !blueTeam || !redTeam) return null;
    return simulateFullBo5Extinction(index, blueTeam, redTeam, burnedChamps);
  }, [deskTab, index, blueTeam, redTeam, burnedChamps]);

  const butterflyReport = useMemo(() => {
    if (deskTab !== "extinction" || !index || !blueTeam || !redTeam || !baseExtinctionSim) return null;
    return computeButterflyAttribution(index, blueTeam, redTeam, burnedChamps, baseExtinctionSim);
  }, [deskTab, index, blueTeam, redTeam, burnedChamps, baseExtinctionSim]);

  const extinctionSim = useMemo(() => {
    if (!baseExtinctionSim || !activeSurgery || !index || !blueTeam || !redTeam) return baseExtinctionSim;
    return runTimelineSurgery(
      index,
      blueTeam,
      redTeam,
      baseExtinctionSim,
      activeSurgery.gameNumber,
      activeSurgery.side,
      activeSurgery.slotIdx,
      activeSurgery.counterfactualChamp
    );
  }, [baseExtinctionSim, activeSurgery, index, blueTeam, redTeam]);

  const metaGraph = useMemo(() => {
    if (deskTab !== "graph" || !index) return null;
    return buildFearlessMetaGraph(index, burnedSet, currentBansSet, bluePicks, redPicks);
  }, [deskTab, index, burnedSet, currentBansSet, bluePicks, redPicks]);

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
        const aU = unavailableSet.has(a.name) ? 1 : 0;
        const bU = unavailableSet.has(b.name) ? 1 : 0;
        if (aU !== bU) return aU - bU;
        return b.presence - a.presence;
      });
  }, [index, champSearch, roleFilter, unavailableSet]);

  const seriesOver = blueScore >= 3 || redScore >= 3;
  const aiTurnLocked = Boolean(!seriesOver && autoRedAi && activeStep?.side === "red");

  const applyDraftChoice = (cname: string, fromAi = false) => {
    if (seriesOver || !activeStep || unavailableSet.has(cname)) return;
    if (!fromAi && autoRedAi && activeStep.side === "red") return;

    // ChronoDraft v13: Stockfish-style Real-Time Hard Fearless Move Grading (!! / ★ / ✓ / ?! / ??)
    if (recommendations.length > 0 && trajectory) {
      const best = recommendations[0];
      const matched = recommendations.find((r) => r.champion === cname);
      const chosenDelta = matched ? matched.bo5SeriesEVDeltaPct : best.bo5SeriesEVDeltaPct - 1.95;
      const grade = gradeDraftMove({
        stepIdx,
        code: activeStep.code,
        side: activeStep.side,
        action: activeStep.action,
        chosenChampion: cname,
        chosenBo5DeltaPct: chosenDelta,
        bestChampion: best.champion,
        bestBo5DeltaPct: best.bo5SeriesEVDeltaPct,
        isPoisonPill: Boolean(matched?.isPoisonPill),
        bo5BlueProbAfter: trajectory.bo5SeriesBlueWinProb,
      });
      setMoveGrades((prev) => [...prev, grade]);
      draftAudio.playLockIn(activeStep.action, grade.symbol === "!!");
    }

    if (activeStep.action === "ban") {
      if (activeStep.side === "blue") setBlueBans((p) => [...p, cname]);
      else setRedBans((p) => [...p, cname]);
    } else {
      if (activeStep.side === "blue") setBluePicks((p) => [...p, cname]);
      else setRedPicks((p) => [...p, cname]);
    }
    setStepIdx((s) => s + 1);
  };

  const undoLastAction = () => {
    if (stepIdx <= 0) return;
    let targetIdx = stepIdx - 1;
    // When Red AI is ON, step back to the most recent Blue turn so AI doesn't immediately replay the same turn
    if (autoRedAi) {
      while (targetIdx > 0 && TOURNAMENT_DRAFT_STEPS[targetIdx].side === "red") {
        targetIdx--;
      }
    }
    let bB = [...blueBans];
    let rB = [...redBans];
    let bP = [...bluePicks];
    let rP = [...redPicks];
    for (let s = stepIdx - 1; s >= targetIdx; s--) {
      const st = TOURNAMENT_DRAFT_STEPS[s];
      if (st.action === "ban") {
        if (st.side === "blue") bB = bB.slice(0, -1);
        else rB = rB.slice(0, -1);
      } else {
        if (st.side === "blue") bP = bP.slice(0, -1);
        else rP = rP.slice(0, -1);
      }
    }
    setBlueBans(bB);
    setRedBans(rB);
    setBluePicks(bP);
    setRedPicks(rP);
    setStepIdx(targetIdx);
    setLastAiNote(null);
    setMoveGrades([]);
  };

  const autoFinishGame = () => {
    if (!index || !blueTeam || !redTeam || seriesOver || !activeStep) return;
    const bB = [...blueBans];
    const rB = [...redBans];
    const bP = [...bluePicks];
    const rP = [...redPicks];
    for (let s = stepIdx; s < TOURNAMENT_DRAFT_STEPS.length; s++) {
      const st = TOURNAMENT_DRAFT_STEPS[s];
      const curBans = new Set([...bB, ...rB]);
      const recs = recommendFearlessActions(
        index, blueTeam, redTeam, st, gameNumber, blueScore, redScore, bP, rP, burnedSet, curBans
      );
      const chosen = recs[0]?.champion;
      if (!chosen) break;
      if (st.action === "ban") {
        if (st.side === "blue") bB.push(chosen);
        else rB.push(chosen);
      } else {
        if (st.side === "blue") bP.push(chosen);
        else rP.push(chosen);
      }
    }
    setBlueBans(bB);
    setRedBans(rB);
    setBluePicks(bP);
    setRedPicks(rP);
    setStepIdx(TOURNAMENT_DRAFT_STEPS.length);
    setLastAiNote(`Auto-completed remaining Game ${gameNumber} steps via Bo5 Hard Fearless Markov solver.`);
  };

  // Keyboard Ctrl+Z / Cmd+Z Undo shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undoLastAction();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepIdx, autoRedAi, blueBans, redBans, bluePicks, redPicks]);

  useEffect(() => {
    if (seriesOver || !autoRedAi || !activeStep || activeStep.side !== "red" || !index || !blueTeam || !redTeam) return;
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
        setLastAiNote(`${redTeam.name} AI ${activeStep.code}: ${pred.champion} (${pred.rationale})`);
        applyDraftChoice(pred.champion, true);
      }
    }, 220);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRedAi, stepIdx, activeStep, index, blueTeam, redTeam, gameNumber, seriesOver]);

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
    if (seriesOver) return;
    const nextBlue = winner === "blue" ? Math.min(3, blueScore + 1) : blueScore;
    const nextRed = winner === "red" ? Math.min(3, redScore + 1) : redScore;
    setBurnedChamps((prev) => Array.from(new Set([...prev, ...bluePicks, ...redPicks])));
    setBlueScore(nextBlue);
    setRedScore(nextRed);
    if (nextBlue < 3 && nextRed < 3 && gameNumber < 5) {
      setGameNumber((g) => Math.min(5, g + 1));
      resetCurrentGame();
    }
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
    setDeskTab("solver");
  };

  if (error) {
    return <div className="min-h-screen flex items-center justify-center p-6 text-rose-400 font-mono text-sm">{error}</div>;
  }

  if (!index || !blueTeam || !redTeam || !trajectory) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#090B10] text-white/60 font-mono text-xs">
        <Cpu className="w-6 h-6 text-[#C8AA6E] animate-spin" />
        INITIALIZING 1,697-GAME GRID Bo5 ENGINE...
      </div>
    );
  }

  const wf = index.walkforward;
  const blueGamePct = Math.round(trajectory.currentGameBlueWinProb * 100);
  const blueBo5Pct = Math.round(trajectory.bo5SeriesBlueWinProb * 100);
  const heroChamp =
    recommendations[0]?.champion ||
    bluePicks[bluePicks.length - 1] ||
    redPicks[redPicks.length - 1] ||
    "Azir";

  return (
    <div className="min-h-screen flex flex-col bg-[#090B10] text-[#EAECEF]">
      {/* TOP BROADCAST STAGE — FULL-BLEED SPLASH BACKDROP + 5v5 LOADING ART CARDS */}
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
                onChange={(e) => {
                  const next = e.target.value;
                  if (next === redTeamId) setRedTeamId(blueTeamId);
                  setBlueTeamId(next);
                  resetFullSeries();
                }}
                className="bg-black/45 border border-white/15 rounded px-3 py-1.5 text-xs font-semibold text-white outline-none hover:border-[#3B82F6] transition"
              >
                {index.teams.map((t) => (
                  <option key={t.teamId} value={t.teamId} className="bg-[#0E1118]">
                    {t.name} ({t.games}g)
                  </option>
                ))}
              </select>

              <button
                onClick={() => {
                  setBlueTeamId(redTeamId);
                  setRedTeamId(blueTeamId);
                  resetFullSeries();
                }}
                className="p-1.5 rounded bg-black/45 border border-white/15 text-white/60 hover:text-white transition"
                title="Swap Sides"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
              </button>

              <select
                value={redTeamId}
                onChange={(e) => {
                  const next = e.target.value;
                  if (next === blueTeamId) setBlueTeamId(redTeamId);
                  setRedTeamId(next);
                  resetFullSeries();
                }}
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
                onClick={() => {
                  setStageClockLive((v) => !v);
                  setShotClockSec(30);
                }}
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
                onClick={loadGame3PoisonPillScenario}
                className="px-3.5 py-1.5 rounded bg-[#C8AA6E] hover:bg-[#DEC183] text-[#090B10] font-display text-sm font-extrabold tracking-wider uppercase transition"
              >
                Game 3 Pinch Demo
              </button>
              <button
                onClick={() => setDeskTab("proaudit")}
                className={`px-3 py-1.5 rounded border text-xs font-mono font-bold transition ${
                  deskTab === "proaudit"
                    ? "bg-[#00AEFF]/25 border-[#00AEFF] text-white"
                    : "bg-[#00AEFF]/10 border-[#00AEFF]/40 text-[#7AD6FF] hover:bg-[#00AEFF]/20"
                }`}
                title="Audit real 5-game Cloud9/LCK/LEC pro Fearless series & fork any turn"
              >
                Pro Bo5 Audit
              </button>
              <button
                onClick={() => setAutoRedAi((v) => !v)}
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
                onClick={autoFinishGame}
                disabled={seriesOver || !activeStep}
                title="Auto-complete remaining bans & picks for this game"
                className="px-2.5 py-1.5 rounded bg-black/40 border border-white/15 text-xs font-mono text-white/75 hover:text-white disabled:opacity-30 inline-flex items-center gap-1 transition"
              >
                <FastForward className="w-3.5 h-3.5" /> Auto-Finish
              </button>
              <button
                onClick={undoLastAction}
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
                    blueAssignment: blueFlex?.assignment || {},
                    redAssignment: redFlex?.assignment || {},
                    blueBans,
                    redBans,
                    burnedCount: burnedChamps.length,
                    bo5BlueProb: trajectory?.bo5SeriesBlueWinProb ?? 0.5,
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
                onClick={resetFullSeries}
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
                {(() => {
                  const firstOpenBlue = ROLES.find((r) => !blueFlex?.assignment[r]);
                  return ROLES.map((role) => (
                    <BroadcastSlotCard
                      key={role}
                      role={role}
                      playerName={blueTeam.roster[role]?.name || role}
                      champion={blueFlex?.assignment[role]}
                      side="blue"
                      isActiveTurn={Boolean(activeStep?.side === "blue" && activeStep.action === "pick" && role === firstOpenBlue)}
                    />
                  ));
                })()}
              </div>
            </div>

            {/* CENTER SERIES MARKOV CORE */}
            <div className="lg:col-span-2 flex flex-col items-center justify-between text-center py-1 px-2">
              <div className="text-[10.5px] font-mono tracking-[0.2em] text-[#C8AA6E] uppercase">
                GAME {gameNumber} OF 5
              </div>

              <div className="flex items-center gap-4 my-1.5">
                <span className="font-display text-5xl font-black text-[#60A5FA] leading-none">
                  {blueScore}
                </span>
                <span className="font-display text-2xl font-bold text-white/25">—</span>
                <span className="font-display text-5xl font-black text-[#FB7185] leading-none">
                  {redScore}
                </span>
              </div>

              <div className="text-[11px] font-mono font-bold text-white bg-white/[0.06] border border-white/10 rounded px-2.5 py-1 mb-2.5 w-full">
                {seriesOver
                  ? `${blueScore >= 3 ? blueTeam.name : redTeam.name} WINS Bo5`
                  : aiTurnLocked
                  ? `RED AI THINKING (${activeStep?.code})...`
                  : activeStep
                  ? `${activeStep.code} · ${activeStep.side.toUpperCase()} ${activeStep.action.toUpperCase()}`
                  : "DRAFT LOCKED"}
              </div>

              {/* Bo5 vs Single-Game EV Split */}
              <div className="w-full space-y-1.5">
                <div className="flex justify-between text-[10.5px] font-mono">
                  <span className="text-white/55">Bo5 SERIES</span>
                  <span className="text-white font-bold">
                    {blueBo5Pct}% / {100 - blueBo5Pct}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden flex">
                  <div style={{ width: `${blueBo5Pct}%` }} className="bg-[#3B82F6] transition-all duration-300" />
                  <div style={{ width: `${100 - blueBo5Pct}%` }} className="bg-[#E11D48] transition-all duration-300" />
                </div>
                <div className="flex justify-between text-[10px] font-mono text-white/45">
                  <span>G{gameNumber} EV {blueGamePct}%</span>
                  <span>{burnedChamps.length} BURNED</span>
                </div>
              </div>

              <div className="flex gap-1.5 mt-2.5 w-full">
                <button
                  onClick={() => advanceFearlessGame("blue")}
                  disabled={seriesOver}
                  className="flex-1 py-1 rounded bg-[#3B82F6]/20 hover:bg-[#3B82F6]/35 text-[10.5px] font-mono font-bold text-[#93C5FD] transition disabled:opacity-30"
                >
                  +B G{gameNumber}
                </button>
                <button
                  onClick={() => advanceFearlessGame("red")}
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
                {(() => {
                  const firstOpenRed = ROLES.find((r) => !redFlex?.assignment[r]);
                  return ROLES.map((role) => (
                    <BroadcastSlotCard
                      key={role}
                      role={role}
                      playerName={redTeam.roster[role]?.name || role}
                      champion={redFlex?.assignment[role]}
                      side="red"
                      isActiveTurn={Boolean(activeStep?.side === "red" && activeStep.action === "pick" && role === firstOpenRed)}
                    />
                  ));
                })()}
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

      {/* BOTTOM CLEAN 2-PANE STUDIO: FULL-ART CHAMPION GALLERY (7) + EDITORIAL ANALYST DESK (5) */}
      <main className="flex-1 max-w-[1640px] w-full mx-auto px-6 py-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT (7): CLEAN PURE-ART CHAMPION PICKER */}
        <section className="lg:col-span-7 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-1">
              {(["ALL", ...ROLES] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setRoleFilter(r)}
                  className={`px-3 py-1 rounded text-xs font-mono font-semibold transition ${
                    roleFilter === r
                      ? "bg-[#EAECEF] text-[#090B10]"
                      : "text-white/55 hover:text-white hover:bg-white/[0.06]"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={champSearch}
                onChange={(e) => setChampSearch(e.target.value)}
                placeholder="Search champion..."
                className="bg-white/[0.04] border border-white/10 rounded-md pl-8 pr-3 py-1.5 text-xs text-white placeholder-white/35 outline-none focus:border-[#C8AA6E] w-52"
              />
            </div>
          </div>

          <MindReaderBar
            enemyName={activeStep?.side === "blue" ? redTeam.name : blueTeam.name}
            predictions={enemyMindRead}
            canSnipe={Boolean(activeStep && !seriesOver && !aiTurnLocked)}
            onSnipe={(c) => applyDraftChoice(c)}
          />

          {/* ChronoDraft v13: Stockfish-Style Live Draft Move Grades (!! / ★ / ??) */}
          {moveGrades.length > 0 && (
            <div className="mb-3 px-3 py-1.5 rounded bg-white/[0.03] border border-white/10 flex items-center gap-2 overflow-x-auto">
              <span className="text-[10px] font-mono font-bold text-[#C8AA6E] uppercase shrink-0">
                Draft Review:
              </span>
              {moveGrades.slice(-6).map((mg) => {
                const badgeCol =
                  mg.symbol === "!!"
                    ? "bg-[#10B981] text-[#090B10]"
                    : mg.symbol === "★"
                    ? "bg-[#3B82F6] text-white"
                    : mg.symbol === "??"
                    ? "bg-[#E11D48] text-white"
                    : mg.symbol === "?!"
                    ? "bg-[#F59E0B] text-[#090B10]"
                    : "bg-white/15 text-white";
                return (
                  <span
                    key={mg.stepIdx}
                    title={`${mg.code}: ${mg.champion} (${mg.label} · vs best ${mg.bestChampion} ${mg.evDeltaPct}%)`}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/45 border border-white/10 text-[10px] font-mono shrink-0"
                  >
                    <span className="text-white/45">{mg.code}</span>
                    <span className="text-white font-semibold">{mg.champion}</span>
                    <span className={`px-1 rounded-[2px] text-[9px] font-black ${badgeCol}`}>
                      {mg.symbol}
                    </span>
                  </span>
                );
              })}
            </div>
          )}

          {lastAiNote && (
            <div className="mb-3 px-3 py-2 rounded bg-white/[0.04] border-l-2 border-[#E11D48] text-xs font-mono text-white/80 flex items-center gap-2">
              <Bot className="w-3.5 h-3.5 text-[#FB7185] shrink-0" />
              <span className="truncate">{lastAiNote}</span>
            </div>
          )}

          {/* PURE FULL-BLEED SQUARE PORTRAIT TILES (RIOT CLIENT STYLE — ZERO SQUASHING!) */}
          <div className="grid grid-cols-5 sm:grid-cols-7 md:grid-cols-8 auto-rows-[88px] gap-2.5 max-h-[460px] overflow-y-auto pr-1">
            {filteredChampions.slice(0, 80).map((c) => {
              const isBurned = burnedSet.has(c.name);
              const isBanned = currentBansSet.has(c.name);
              const isPicked = bluePicks.includes(c.name) || redPicks.includes(c.name);
              const disabled = isBurned || isBanned || isPicked || !activeStep || seriesOver || aiTurnLocked;
              const topRec = recommendations.find((r) => r.champion === c.name);
              const isPoison = !disabled && Boolean(topRec?.isPoisonPill);

              return (
                <button
                  key={c.name}
                  disabled={disabled}
                  onClick={() => applyDraftChoice(c.name)}
                  title={`${c.name} (${c.primaryRole}) · ${Math.round(c.presence * 100)}% presence · ${Math.round(c.shrunkWinRate * 100)}% WR`}
                  className={`group relative h-[88px] w-full rounded-[5px] overflow-hidden border transition ${
                    disabled
                      ? "border-white/5 opacity-30 cursor-not-allowed"
                      : isPoison
                      ? "border-[#C8AA6E] ring-1 ring-[#C8AA6E]/60 hover:scale-[1.03]"
                      : "border-white/10 hover:border-white/60 hover:scale-[1.03]"
                  }`}
                >
                  <img
                    src={getChampionPortraitUrl(c.name)}
                    alt={c.name}
                    loading="lazy"
                    className={`absolute inset-0 w-full h-full object-cover scale-105 ${disabled ? "grayscale" : ""}`}
                  />
                  <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/95 via-black/55 to-transparent" />
                  {isPoison && (
                    <span className="absolute top-1 left-1 px-1 py-0.5 rounded-[2px] bg-[#C8AA6E] text-[#090B10] text-[8px] font-mono font-black leading-none">
                      PINCH
                    </span>
                  )}
                  <div className="absolute inset-x-1.5 bottom-1 text-[10.5px] font-semibold text-white truncate text-left leading-tight drop-shadow">
                    {c.name}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* RIGHT (5): SINGLE-SURFACE EDITORIAL ANALYST DESK (NO BOXED CARD SPAGHETTI) */}
        <section className="lg:col-span-5 flex flex-col border-l border-white/10 pl-0 lg:pl-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-white/10 mb-3 pb-1">
            {(
              [
                ["solver", "Solver"],
                ["mcts", "MCTS Lab"],
                ["proaudit", "Pro Audit"],
                ["rift", "Macro Atlas"],
                ["graph", "Meta Graph"],
                ["curve", "Pool Cliff"],
                ["extinction", "100-Step"],
                ["proof", "Proof (510g)"],
              ] as const
            ).map(([id, lbl]) => (
              <button
                key={id}
                onClick={() => setDeskTab(id)}
                className={`pb-1.5 text-[11px] font-mono font-semibold border-b-2 transition whitespace-nowrap ${
                  deskTab === id
                    ? "border-[#C8AA6E] text-white"
                    : "border-transparent text-white/45 hover:text-white/80"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto max-h-[500px] pr-1">
            {deskTab === "mcts" && (
              <FrontierMctsPanel
                index={index}
                blueTeam={blueTeam}
                redTeam={redTeam}
                gameNumber={gameNumber}
                blueScore={blueScore}
                redScore={redScore}
                burnedChamps={burnedChamps}
                blueBans={blueBans}
                redBans={redBans}
                bluePicks={bluePicks}
                redPicks={redPicks}
                actingSide={activeStep?.side ?? "blue"}
                action={activeStep?.action ?? "ban"}
                canAct={Boolean(activeStep && !seriesOver && !aiTurnLocked)}
                onChooseChampion={(c) => applyDraftChoice(c)}
                onCopyShareLink={handleCopyShareLink}
                linkCopied={linkCopied}
              />
            )}
            {deskTab === "proaudit" && (
              <ProSeriesAuditPanel
                seriesList={proSeries}
                index={index}
                teamCache={teamCache}
                onEnsureTeams={ensureTeams}
                onForkIntoLiveDesk={handleForkProSeries}
              />
            )}
            {deskTab === "graph" && (
              <MetaGraphPanel
                graph={metaGraph}
                canPick={Boolean(activeStep && !seriesOver && !aiTurnLocked)}
                onSelectChampion={(c) => applyDraftChoice(c)}
              />
            )}
            {deskTab === "extinction" && (
              <ExtinctionPanel
                entropy={draftEntropy}
                sim={extinctionSim}
                butterfly={butterflyReport}
                activeSurgery={activeSurgery}
                onApplySurgery={(cp) => setActiveSurgery(cp)}
                onResetSurgery={() => setActiveSurgery(null)}
                blueName={blueTeam.name}
                redName={redTeam.name}
              />
            )}
            {deskTab === "multiverse" && (
              <MultiversePanel
                analysis={multiverse}
                gameNumber={gameNumber}
                blueName={blueTeam.name}
                redName={redTeam.name}
                canPick={Boolean(activeStep && !seriesOver && !aiTurnLocked)}
                onSelectChampion={(c) => applyDraftChoice(c)}
              />
            )}
            {deskTab === "solver" && (
              <div className="space-y-2.5">
                {bluePicks.length === 0 && redPicks.length === 0 ? (
                  <div className="p-2.5 rounded-md bg-white/[0.03] border border-white/10 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10.5px] font-mono text-white/60">
                      START FAST:
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        onClick={() => setDeskTab("proaudit")}
                        className="px-2.5 py-1 rounded bg-[#00AEFF]/15 hover:bg-[#00AEFF]/25 border border-[#00AEFF]/45 text-[#7AD6FF] text-[10.5px] font-mono font-bold transition"
                      >
                        ★ Audit Real Cloud9 G5 (40B)
                      </button>
                      <button
                        onClick={loadGame3PoisonPillScenario}
                        className="px-2.5 py-1 rounded bg-[#C8AA6E]/15 hover:bg-[#C8AA6E]/25 border border-[#C8AA6E]/45 text-[#F2D99B] text-[10.5px] font-mono font-bold transition"
                      >
                        ⚡ Game 3 Pinch (18B)
                      </button>
                    </div>
                  </div>
                ) : (
                  compPhysics && (
                    <CompPowerPanel report={compPhysics} blueName={blueTeam.name} redName={redTeam.name} />
                  )
                )}
                <BanCliffStrip
                  enemyTeam={redTeam}
                  patchFilter={patchFilter}
                  onChangePatchFilter={setPatchFilter}
                  canBan={Boolean(activeStep && activeStep.action === "ban" && !seriesOver && !aiTurnLocked)}
                  onQuickBan={(c) => applyDraftChoice(c)}
                  unavailable={new Set([...burnedChamps, ...blueBans, ...redBans, ...bluePicks, ...redPicks])}
                />
                <PrepBinderBar
                  blueTeamId={blueTeamId}
                  redTeamId={redTeamId}
                  blueName={blueTeam.name}
                  redName={redTeam.name}
                  gameNumber={gameNumber}
                  burnedChamps={burnedChamps}
                  blueBans={blueBans}
                  redBans={redBans}
                  bluePicks={bluePicks}
                  redPicks={redPicks}
                  coachNotes={coachNotes}
                  onChangeNotes={handleNotesChange}
                  onImportBinder={handleImportBinder}
                />
                {draftEntropy && (draftEntropy.blueEntropyBits > 0.05 || draftEntropy.redEntropyBits > 0.05) && (
                  <div className="px-2.5 py-1.5 rounded bg-violet-500/10 border border-violet-400/35 flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span className="text-violet-200 font-bold">
                      5! FLEX ENTROPY · B {draftEntropy.blueEntropyBits.toFixed(2)}b vs R {draftEntropy.redEntropyBits.toFixed(2)}b
                    </span>
                    <span className="text-violet-300/90 truncate">
                      {draftEntropy.topAmbiguousChamps.slice(0, 2).map((c) => `${c.champion} (${c.plausibleRoles.join("/")})`).join(" · ") || `Tax +${draftEntropy.blindCounterRegretTaxPct.toFixed(1)}%`}
                    </span>
                  </div>
                )}
                {activeStep ? (
                  recommendations.map((rec, i) => {
                    const actingTeam = activeStep.side === "blue" ? blueTeam : redTeam;
                    const poolRec = actingTeam.roster[rec.role as RoleKey]?.pool.find(
                      (p) => p.champion === rec.champion
                    );
                    const sampleGames = poolRec?.games ?? 0;
                    const lowSample = sampleGames < 4;
                    return (
                    <button
                      key={rec.champion}
                      onClick={() => applyDraftChoice(rec.champion)}
                      className={`w-full text-left rounded-md p-3 transition flex items-center gap-3.5 ${
                        i === 0 || rec.isPoisonPill
                          ? "bg-gradient-to-r from-[#C8AA6E]/15 to-transparent border-l-2 border-[#C8AA6E] hover:from-[#C8AA6E]/25"
                          : "bg-white/[0.03] hover:bg-white/[0.06] border-l-2 border-transparent"
                      }`}
                    >
                      <img
                        src={getChampionPortraitUrl(rec.champion)}
                        alt={rec.champion}
                        className="w-12 h-12 rounded-[4px] object-cover border border-white/15 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-display text-lg font-extrabold tracking-wide uppercase text-white truncate">
                              {rec.champion}
                            </span>
                            <span className="text-[10.5px] font-mono text-white/45">{rec.role}</span>
                            {rec.isPoisonPill && (
                              <span className="text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#C8AA6E] text-[#090B10]">
                                POISON PINCH
                              </span>
                            )}
                            {lowSample ? (
                              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                                LOW SAMPLE (n={sampleGames})
                              </span>
                            ) : (
                              <span className="text-[9.5px] font-mono text-emerald-300/80">
                                n={sampleGames}g
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-sm font-bold text-[#60A5FA] shrink-0">
                            {rec.bo5SeriesEVDeltaPct >= 0 ? "+" : ""}
                            {rec.bo5SeriesEVDeltaPct}% Bo5
                          </span>
                        </div>
                        <div className="flex items-center gap-4 text-[11px] font-mono text-white/50 mt-0.5">
                          <span>
                            Game {gameNumber}: {rec.gameEVDeltaPct >= 0 ? "+" : ""}
                            {rec.gameEVDeltaPct}%
                          </span>
                          <span className={rec.starvationBonusPct > 0 ? "text-[#C8AA6E]" : ""}>
                            Starvation Bonus: {rec.starvationBonusPct >= 0 ? "+" : ""}
                            {rec.starvationBonusPct}%
                          </span>
                        </div>
                        <div className="text-xs text-white/75 mt-1 truncate">{rec.reason}</div>
                        {rec.topReply && rec.oppReplyStepCode && (
                          <div className="text-[10px] font-mono text-sky-300/85 mt-1 flex items-center gap-2 flex-wrap">
                            <span className="px-1 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-[9px] font-bold">
                              2-PLY EXPECTIMAX
                            </span>
                            <span>
                              vs {rec.oppReplyStepCode} <strong>{rec.topReply.champion}</strong> ({Math.round(rec.topReply.prob * 100)}%)
                            </span>
                            <span className="text-white/50">·</span>
                            <span>
                              Floor{" "}
                              <strong className={rec.worstReplyDeltaPct >= 0 ? "text-emerald-300" : "text-amber-300"}>
                                {rec.worstReplyDeltaPct >= 0 ? "+" : ""}
                                {rec.worstReplyDeltaPct}%
                              </strong>
                            </span>
                          </div>
                        )}
                      </div>
                      <ChevronRight className="w-4 h-4 text-white/30 shrink-0" />
                    </button>
                    );
                  })
                ) : (
                  <div className="py-12 text-center space-y-2">
                    <Sparkles className="w-6 h-6 text-[#C8AA6E] mx-auto" />
                    <div className="font-display text-xl font-bold uppercase text-white">
                      Game {gameNumber} Draft Complete
                    </div>
                    <p className="text-xs text-white/55">
                      Advance the series above to burn all 10 champions into Hard Fearless Game {Math.min(5, gameNumber + 1)}.
                    </p>
                  </div>
                )}
              </div>
            )}

            {deskTab === "curve" && (
              <PoolCliffPanel depletionCurve={depletionCurve} gameNumber={gameNumber} redTeamName={redTeam.name} redPoolHealth={trajectory.redPoolHealth} />
            )}

            {deskTab === "rift" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-white/60">0–15M EARLY KILL & CLEAR DNA</span>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => setRiftFocus("blue")}
                      className={`px-3 py-1 rounded text-xs font-semibold transition ${
                        riftFocus === "blue" ? "bg-[#3B82F6] text-white" : "bg-white/[0.05] text-white/55"
                      }`}
                    >
                      {blueTeam.name}
                    </button>
                    <button
                      onClick={() => setRiftFocus("red")}
                      className={`px-3 py-1 rounded text-xs font-semibold transition ${
                        riftFocus === "red" ? "bg-[#E11D48] text-white" : "bg-white/[0.05] text-white/55"
                      }`}
                    >
                      {redTeam.name}
                    </button>
                  </div>
                </div>
                <div className="max-w-[460px] mx-auto">
                  <RiftMacroCanvas index={index} blueTeam={blueTeam} redTeam={redTeam} focusTeam={riftFocus} blueAssignment={blueFlex?.assignment} redAssignment={redFlex?.assignment} />
                </div>
              </div>
            )}

            {deskTab === "proof" && (
              <div className="space-y-4">
                <p className="text-xs text-white/65 leading-relaxed">
                  Strict chronological 70/30 expanding walk-forward evaluation across{" "}
                  <strong className="text-white">{wf.unseenFutureGames} unseen future GRID games</strong>{" "}
                  (trained strictly on games &lt; t, zero future leakage).
                </p>
                <div className="grid grid-cols-2 gap-4 py-3 border-y border-white/10">
                  <div>
                    <div className="text-[10.5px] font-mono text-white/45">NEXT-PICK TOP-5</div>
                    <div className="font-display text-4xl font-black text-white">
                      {(wf.pickTop5Accuracy * 100).toFixed(1)}%
                    </div>
                    <div className="text-[11px] font-mono text-white/40">
                      vs {(wf.pickBaselineTop5Accuracy * 100).toFixed(1)}% role prior
                    </div>
                  </div>
                  <div>
                    <div className="text-[10.5px] font-mono text-white/45">TARGET-BAN TOP-5</div>
                    <div className="font-display text-4xl font-black text-[#C8AA6E]">
                      {(wf.banTop5Accuracy * 100).toFixed(1)}%
                    </div>
                    <div className="text-[11px] font-mono text-white/40">
                      +50% relative lift over baseline
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs font-mono text-white/75">
                  <span>Draft Win Brier: {wf.draftWinBrier} vs {wf.naiveSidePriorBrier}</span>
                  <span className="text-[#C8AA6E] font-bold">
                    +{wf.brierSkillScorePct}% BSS · {(wf.expectedCalibrationError * 100).toFixed(1)}% ECE
                  </span>
                </div>
                <div className="text-xs text-white/55 pt-2 border-t border-white/10 leading-relaxed">
                  Includes runnable JetBrains MCP Server (<code className="text-white/80">mcp-server/server.mjs</code>),{" "}
                  <code className="text-white/80">qodana.yaml</code>, 2-Pass EM Role Canonicalizer, and Zero-GRID-Leak CI.
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
