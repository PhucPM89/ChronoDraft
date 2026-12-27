import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { ChronoDraftIndex, TeamLoLDossier } from "../../types";
import { solveFlexRoles } from "../flexSolver";
import { predictOpponentAction, simulateBo5PoolDepletion } from "../bo5Simulator";
import { computeMultiverseAnalysis } from "../multiverseTree";
import { computeDraftInfoWarfare, simulateFullBo5Extinction } from "../extinctionSim";
import { computeButterflyAttribution, runTimelineSurgery } from "../butterflySurgery";
import { evaluateCompPhysics } from "../compPhysics";
import { buildRift5v5Simulation, interpolateRiftPos } from "../riftSim5v5";
import { buildFearlessMetaGraph } from "../metaGraph";
import { gradeDraftMove } from "../draftGrader";
import { getChampionPortraitUrl } from "../ddragon";
import {
  evaluateBo5Trajectory,
  evaluateTeamPoolHealth,
  recommendFearlessActions,
  solveBo5SeriesProbability,
  TOURNAMENT_DRAFT_STEPS,
} from "../fearlessMdp";

const MOCK_INDEX: ChronoDraftIndex = {
  version: "1.0.0",
  generatedAt: "2026-12-27T00:00:00Z",
  corpus: {
    seriesCount: 745,
    gamesCount: 1697,
    teamsInCatalog: 40,
    championsCount: 140,
    synergyPairsCount: 400,
    counterPairsCount: 300,
  },
  walkforward: {
    methodology: "Chronological 70/30",
    trainGames: 1188,
    unseenFutureGames: 509,
    pickTop5Accuracy: 0.54,
    pickBaselineTop5Accuracy: 0.38,
    pickSlotsEvaluated: 5090,
    banTop5Accuracy: 0.45,
    banBaselineTop5Accuracy: 0.25,
    bansEvaluated: 5090,
    draftWinBrier: 0.241,
    naiveSidePriorBrier: 0.249,
    brierSkillScorePct: 3.2,
    expectedCalibrationError: 0.021,
  },
  teams: [],
  champions: {
    "K'Sante": { name: "K'Sante", picks: 200, bans: 120, presence: 0.4, winRate: 0.52, shrunkWinRate: 0.52, primaryRole: "TOP", roles: { TOP: 0.96, MID: 0.04 }, flexEntropy: 0.24, g35Picks: 40, g35WinRate: 0.55 },
    "Rumble": { name: "Rumble", picks: 180, bans: 150, presence: 0.42, winRate: 0.54, shrunkWinRate: 0.54, primaryRole: "TOP", roles: { TOP: 0.98 }, flexEntropy: 0.1, g35Picks: 35, g35WinRate: 0.53 },
    "Skarner": { name: "Skarner", picks: 210, bans: 190, presence: 0.5, winRate: 0.55, shrunkWinRate: 0.55, primaryRole: "JGL", roles: { JGL: 0.99 }, flexEntropy: 0.08, g35Picks: 30, g35WinRate: 0.57 },
    "Vi": { name: "Vi", picks: 190, bans: 100, presence: 0.38, winRate: 0.51, shrunkWinRate: 0.51, primaryRole: "JGL", roles: { JGL: 1.0 }, flexEntropy: 0.0, g35Picks: 45, g35WinRate: 0.52 },
    "Yone": { name: "Yone", picks: 160, bans: 140, presence: 0.36, winRate: 0.53, shrunkWinRate: 0.53, primaryRole: "MID", roles: { MID: 0.62, TOP: 0.38 }, flexEntropy: 0.96, g35Picks: 25, g35WinRate: 0.52 },
    "Azir": { name: "Azir", picks: 175, bans: 90, presence: 0.32, winRate: 0.51, shrunkWinRate: 0.51, primaryRole: "MID", roles: { MID: 1.0 }, flexEntropy: 0.0, g35Picks: 30, g35WinRate: 0.54 },
    "Varus": { name: "Varus", picks: 220, bans: 110, presence: 0.41, winRate: 0.52, shrunkWinRate: 0.52, primaryRole: "BOT", roles: { BOT: 0.95, TOP: 0.05 }, flexEntropy: 0.28, g35Picks: 40, g35WinRate: 0.51 },
    "Rell": { name: "Rell", picks: 230, bans: 80, presence: 0.39, winRate: 0.53, shrunkWinRate: 0.53, primaryRole: "SUP", roles: { SUP: 1.0 }, flexEntropy: 0.0, g35Picks: 50, g35WinRate: 0.52 },
  },
  synergies: [{ a: "Azir", b: "Skarner", n: 24, wr: 0.67, shrunkWr: 0.63 }],
  counters: [{ a: "Rumble", b: "K'Sante", n: 22, wr: 0.64, shrunkWr: 0.61 }],
};

const makeTeam = (id: string, name: string, narrowTop: boolean): TeamLoLDossier => ({
  teamId: id,
  name,
  isCloud9: id === "47351",
  games: 80,
  wins: 48,
  winRate: 0.6,
  winCI: [0.49, 0.7],
  blueWinRate: 0.62,
  redWinRate: 0.58,
  g35Games: 20,
  g35WinRate: 0.6,
  patches: ["15.2"],
  roster: {
    TOP: {
      playerId: "p1",
      name: narrowTop ? "NarrowTop" : "DeepTop",
      role: "TOP",
      games: 40,
      winRate: 0.58,
      uniqueChamps: narrowTop ? 2 : 6,
      poolEntropy: narrowTop ? 0.95 : 2.5,
      poolCliffTop2: narrowTop ? 0.95 : 0.35,
      pool: narrowTop
        ? [
            { champion: "K'Sante", games: 20, wins: 13, winRate: 0.65, shrunkWinRate: 0.62 },
            { champion: "Rumble", games: 18, wins: 11, winRate: 0.61, shrunkWinRate: 0.59 },
          ]
        : [
            { champion: "K'Sante", games: 10, wins: 6, winRate: 0.6, shrunkWinRate: 0.57 },
            { champion: "Rumble", games: 10, wins: 6, winRate: 0.6, shrunkWinRate: 0.57 },
            { champion: "Yone", games: 8, wins: 5, winRate: 0.62, shrunkWinRate: 0.58 },
          ],
    },
    JGL: {
      playerId: "p2",
      name: "Blaber",
      role: "JGL",
      games: 40,
      winRate: 0.6,
      uniqueChamps: 5,
      poolEntropy: 2.1,
      poolCliffTop2: 0.45,
      pool: [
        { champion: "Skarner", games: 14, wins: 9, winRate: 0.64, shrunkWinRate: 0.61 },
        { champion: "Vi", games: 12, wins: 7, winRate: 0.58, shrunkWinRate: 0.56 },
      ],
    },
  },
  topBansByTeam: [],
  topBansAgainstTeam: [],
  macro: {
    topPathShare: 0.62,
    botPathShare: 0.38,
    firstBloodRate: 0.55,
    firstTowerRate: 0.6,
    avgGrubsPerGame: 3.1,
    grubWinRate: 0.72,
    avgDragonsPerGame: 2.4,
    heraldRate: 0.58,
    earlyKills: [[5000, 10000, 0, 6.2]],
  },
});

describe("ChronoDraft — Bo5 Hard Fearless Markov & Flex-Role Solver Suite", () => {
  it("Official Tournament Draft has exactly 20 steps (10 bans, 10 picks)", () => {
    expect(TOURNAMENT_DRAFT_STEPS.length).toBe(20);
    expect(TOURNAMENT_DRAFT_STEPS.filter((s) => s.action === "ban").length).toBe(10);
    expect(TOURNAMENT_DRAFT_STEPS.filter((s) => s.action === "pick").length).toBe(10);
  });

  it("Backward-Induction Bo5 Markov Value satisfies exact boundary & symmetry laws", () => {
    expect(solveBo5SeriesProbability(3, 1, 0.5, 0.5)).toBe(1.0);
    expect(solveBo5SeriesProbability(2, 3, 0.5, 0.5)).toBe(0.0);
    expect(solveBo5SeriesProbability(0, 0, 0.5, 0.5)).toBeCloseTo(0.5, 4);
    expect(solveBo5SeriesProbability(2, 2, 0.62, 0.4)).toBeCloseTo(0.62, 4);
    // Winning advantage in Games 2-5 strictly boosts Bo5 probability at 0-0 even when Game 1 is 50/50
    expect(solveBo5SeriesProbability(0, 0, 0.5, 0.65)).toBeGreaterThan(0.65);
  });

  it("Pool-Collapse Cliff sharply penalizes a narrow 2-trick player when top 2 champions are burned", () => {
    const opp = makeTeam("2", "NarrowOpp", true);
    const fresh = evaluateTeamPoolHealth(opp, new Set(), MOCK_INDEX.champions).find((h) => h.role === "TOP")!;
    const starved = evaluateTeamPoolHealth(opp, new Set(["K'Sante", "Rumble"]), MOCK_INDEX.champions).find((h) => h.role === "TOP")!;

    expect(fresh.starvationRisk).toBe("STRAINED");
    expect(starved.starvationRisk).toBe("CRITICAL");
    expect(starved.comfortPower).toBeLessThan(fresh.comfortPower - 0.12);
  });

  it("Exact Bipartite Flex Solver resolves flex champions (Yone TOP/MID) to valid unique roles", () => {
    const res = solveFlexRoles(["Yone", "Azir", "Skarner", "Varus", "Rell"], MOCK_INDEX.champions);
    expect(res.assignment.TOP).toBe("Yone");
    expect(res.assignment.MID).toBe("Azir");
    expect(res.assignment.JGL).toBe("Skarner");
    expect(res.flexChampions).toContain("Yone");
    expect(res.flexAmbiguityBits).toBeGreaterThan(0.8);
  });

  it("Hard Fearless Recommender NEVER suggests an already burned or banned champion and detects Poison-Pill pinches", () => {
    const blue = makeTeam("47351", "Cloud9 Kia", false);
    const red = makeTeam("99", "Opponent", true);
    const burned = new Set(["K'Sante"]);
    const bans = new Set(["Vi"]);
    const stepB1 = TOURNAMENT_DRAFT_STEPS[6]; // B1 pick
    const recs = recommendFearlessActions(MOCK_INDEX, blue, red, stepB1, 2, 1, 0, [], [], burned, bans);

    expect(recs.length).toBeGreaterThan(0);
    for (const r of recs) {
      expect(burned.has(r.champion)).toBe(false);
      expect(bans.has(r.champion)).toBe(false);
    }
    const rumbleRec = recs.find((r) => r.champion === "Rumble");
    expect(rumbleRec?.isPoisonPill).toBe(true);

    const traj = evaluateBo5Trajectory(MOCK_INDEX, blue, red, 2, 1, 0, ["Rumble"], [], burned, bans);
    expect(traj.bo5SeriesBlueWinProb).toBeGreaterThan(0.5);
  });

  it("Real GRID 1,697-game dataset passes canonical role & zero-empty-champion contract (Cloud9 Kia)", () => {
    const dataDir = path.resolve(__dirname, "../../../public/data");
    const realIndex = JSON.parse(fs.readFileSync(path.join(dataDir, "index.json"), "utf8")) as ChronoDraftIndex;
    const c9 = JSON.parse(fs.readFileSync(path.join(dataDir, "teams/47351.json"), "utf8")) as TeamLoLDossier;

    expect(realIndex.corpus.gamesCount).toBe(1697);
    expect(realIndex.champions[""]).toBeUndefined();
    expect(realIndex.walkforward.pickTop5Accuracy).toBeGreaterThan(0.5);
    expect(realIndex.walkforward.banTop5Accuracy).toBeGreaterThan(realIndex.walkforward.banBaselineTop5Accuracy);
    expect(realIndex.walkforward.brierSkillScorePct).toBeGreaterThan(5.0);

    expect(c9.roster.TOP?.name).toBe("Thanatos");
    expect(c9.roster.JGL?.name).toBe("Blaber");
    expect(c9.roster.MID?.name).toBe("Loki");
    expect(c9.roster.BOT?.name).toBe("Zven");
    expect(c9.roster.SUP?.name).toBe("Vulcan");
    expect(c9.macro.avgDragonsPerGame).toBeGreaterThan(1.0);
    expect(c9.macro.avgDragonsPerGame).toBeLessThan(4.0);
  });

  it("Opponent AI Coach returns legal GRID-backed bans and picks excluding burned/picked champs", () => {
    const dataDir = path.resolve(__dirname, "../../../public/data");
    const realIndex = JSON.parse(fs.readFileSync(path.join(dataDir, "index.json"), "utf8")) as ChronoDraftIndex;
    const c9 = JSON.parse(fs.readFileSync(path.join(dataDir, "teams/47351.json"), "utf8")) as TeamLoLDossier;
    const geng = JSON.parse(fs.readFileSync(path.join(dataDir, "teams/47558.json"), "utf8")) as TeamLoLDossier;

    const burned = new Set(["Varus", "Vi", "Azir", "Rumble"]);
    const bans = new Set(["Gwen"]);
    const banPred = predictOpponentAction(realIndex, c9, geng, TOURNAMENT_DRAFT_STEPS[1], 2, 1, 0, [], [], burned, bans);
    expect(banPred).not.toBeNull();
    expect(burned.has(banPred!.champion)).toBe(false);
    expect(bans.has(banPred!.champion)).toBe(false);

    const pickPred = predictOpponentAction(realIndex, c9, geng, TOURNAMENT_DRAFT_STEPS[7], 2, 1, 0, ["Xin Zhao"], [], burned, bans);
    expect(pickPred).not.toBeNull();
    expect(pickPred!.champion).not.toBe("Xin Zhao");
    expect(burned.has(pickPred!.champion)).toBe(false);
  });

  it("Bo5 Pool Depletion trajectory monotonically increases burned champions from Game 1 to Game 5", () => {
    const dataDir = path.resolve(__dirname, "../../../public/data");
    const realIndex = JSON.parse(fs.readFileSync(path.join(dataDir, "index.json"), "utf8")) as ChronoDraftIndex;
    const c9 = JSON.parse(fs.readFileSync(path.join(dataDir, "teams/47351.json"), "utf8")) as TeamLoLDossier;
    const geng = JSON.parse(fs.readFileSync(path.join(dataDir, "teams/47558.json"), "utf8")) as TeamLoLDossier;

    const curve = simulateBo5PoolDepletion(realIndex, c9, geng, 1, new Set(), []);
    expect(curve.length).toBe(5);
    expect(curve[4].burnedCount).toBeGreaterThanOrEqual(40);
    expect(curve[4].blueComfortTotal).toBeLessThan(curve[0].blueComfortTotal);
    expect(curve[4].redComfortTotal).toBeLessThan(curve[0].redComfortTotal);
  });

  it("Data Dragon portrait mapper resolves tricky LoL champion names cleanly", () => {
    expect(getChampionPortraitUrl("Wukong")).toContain("/MonkeyKing.png");
    expect(getChampionPortraitUrl("K'Sante")).toContain("/KSante.png");
    expect(getChampionPortraitUrl("Renata Glasc")).toContain("/Renata.png");
    expect(getChampionPortraitUrl("Kai'Sa")).toContain("/Kaisa.png");
  });

  it("Game 5 Hard Fearless stress test: 40 burned + 10 banned champs still yields valid open-role picks through all 20 steps", () => {
    const dataDir = path.resolve(__dirname, "../../../public/data");
    const realIndex = JSON.parse(fs.readFileSync(path.join(dataDir, "index.json"), "utf8")) as ChronoDraftIndex;
    const c9 = JSON.parse(fs.readFileSync(path.join(dataDir, "teams/47351.json"), "utf8")) as TeamLoLDossier;
    const geng = JSON.parse(fs.readFileSync(path.join(dataDir, "teams/47558.json"), "utf8")) as TeamLoLDossier;

    const top40 = Object.values(realIndex.champions)
      .sort((a, b) => b.presence - a.presence)
      .slice(0, 40)
      .map((c) => c.name);
    const burned = new Set(top40);
    const bans = new Set<string>();
    const bluePicks: string[] = [];
    const redPicks: string[] = [];

    for (const step of TOURNAMENT_DRAFT_STEPS) {
      const recs = recommendFearlessActions(realIndex, c9, geng, step, 5, 2, 2, bluePicks, redPicks, burned, bans);
      expect(recs.length).toBeGreaterThan(0);
      const chosen = recs[0].champion;
      expect(burned.has(chosen)).toBe(false);
      expect(bans.has(chosen)).toBe(false);
      if (step.action === "ban") bans.add(chosen);
      else if (step.side === "blue") bluePicks.push(chosen);
      else redPicks.push(chosen);
    }
    expect(bluePicks.length).toBe(5);
    expect(redPicks.length).toBe(5);
    expect(bans.size).toBe(10);
  }, 15000);

  it("Depth-2 Adversarial Minimax Draft Solver & Bo5 Multiverse Tree satisfy minimax floor <= greedy EV & conservation of probability", () => {
    const dataDir = path.resolve(__dirname, "../../../public/data");
    const realIndex = JSON.parse(fs.readFileSync(path.join(dataDir, "index.json"), "utf8")) as ChronoDraftIndex;
    const c9 = JSON.parse(fs.readFileSync(path.join(dataDir, "teams/47351.json"), "utf8")) as TeamLoLDossier;
    const geng = JSON.parse(fs.readFileSync(path.join(dataDir, "teams/47558.json"), "utf8")) as TeamLoLDossier;

    const top18 = Object.values(realIndex.champions)
      .sort((a, b) => b.presence - a.presence)
      .slice(0, 18)
      .map((c) => c.name);
    const analysis = computeMultiverseAnalysis(
      realIndex,
      c9,
      geng,
      TOURNAMENT_DRAFT_STEPS[6],
      6,
      3,
      1,
      1,
      [],
      [],
      new Set(top18),
      new Set()
    );

    expect(analysis.candidates.length).toBeGreaterThan(0);
    for (const c of analysis.candidates) {
      expect(c.minimaxFloorPct).toBeLessThanOrEqual(c.greedyEVPct + 0.01);
      expect(c.enemyBestReply.length).toBeGreaterThan(0);
    }
    const terminalSum = analysis.treeNodes
      .filter((n) => n.outcome !== "ongoing")
      .reduce((s, n) => s + n.reachProb, 0);
    expect(terminalSum).toBeCloseTo(1.0, 2);
    expect(analysis.expectedSeriesLength).toBeGreaterThanOrEqual(4.0);
    expect(analysis.expectedSeriesLength).toBeLessThanOrEqual(5.0);
  });

  it("ChronoDraft v5: Exact Shannon Role-Entropy Information Warfare & Full 100-Step Bo5 Extinction Simulator", () => {
    const dataDir = path.resolve(__dirname, "../../../public/data");
    const realIndex = JSON.parse(fs.readFileSync(path.join(dataDir, "index.json"), "utf8")) as ChronoDraftIndex;
    const c9 = JSON.parse(fs.readFileSync(path.join(dataDir, "teams/47351.json"), "utf8")) as TeamLoLDossier;
    const geng = JSON.parse(fs.readFileSync(path.join(dataDir, "teams/47558.json"), "utf8")) as TeamLoLDossier;

    // Flex ambiguity: Jayce + Aurora + Poppy produces higher Shannon role entropy than fixed-role Jinx + Nautilus + Sejuani
    const flexWar = computeDraftInfoWarfare(realIndex, c9, geng, ["Jayce", "Aurora", "Poppy"], ["Jinx", "Nautilus", "Sejuani"]);
    expect(flexWar.blueEntropyBits).toBeGreaterThan(flexWar.redEntropyBits);
    expect(flexWar.blindCounterRegretTaxPct).toBeGreaterThan(0);

    // Full Bo5 Extinction Simulation completes 3-5 games with monotonic burned pool & valid 5v5 rosters
    const sim = simulateFullBo5Extinction(realIndex, c9, geng);
    expect(sim.games.length).toBeGreaterThanOrEqual(3);
    expect(sim.games.length).toBeLessThanOrEqual(5);
    expect(Math.max(sim.finalBlueScore, sim.finalRedScore)).toBe(3);
    expect(sim.bluePlayers.length).toBe(5);
    expect(sim.redPlayers.length).toBe(5);
    for (const gm of sim.games) {
      expect(gm.bluePicks.length).toBe(5);
      expect(gm.redPicks.length).toBe(5);
    }
  }, 15000);

  it("ChronoDraft v6: Counterfactual Butterfly-Effect Timeline Surgery mutates G1 pick and legally ripples entire Bo5", () => {
    const dataDir = path.resolve(__dirname, "../../../public/data");
    const realIndex = JSON.parse(fs.readFileSync(path.join(dataDir, "index.json"), "utf8")) as ChronoDraftIndex;
    const c9 = JSON.parse(fs.readFileSync(path.join(dataDir, "teams/47351.json"), "utf8")) as TeamLoLDossier;
    const geng = JSON.parse(fs.readFileSync(path.join(dataDir, "teams/47558.json"), "utf8")) as TeamLoLDossier;

    const report = computeButterflyAttribution(realIndex, c9, geng);
    expect(report.causalPicks.length).toBeGreaterThan(0);
    expect(report.bestButterflySwap).not.toBeNull();

    const swap = report.bestButterflySwap!;
    const mutated = runTimelineSurgery(
      realIndex,
      c9,
      geng,
      report.baseline,
      swap.gameNumber,
      swap.side,
      swap.slotIdx,
      swap.counterfactualChamp
    );
    expect(mutated.games.length).toBeGreaterThanOrEqual(3);
    expect(mutated.games[swap.gameNumber - 1].bluePicks[swap.slotIdx]).toBe(swap.counterfactualChamp);
  }, 15000);

  it("ChronoDraft v7: Comp Power-Spike Physics distinguishes early-tempo vs late-scaling 5v5 drafts", () => {
    const dataDir = path.resolve(__dirname, "../../../public/data");
    const realIndex = JSON.parse(fs.readFileSync(path.join(dataDir, "index.json"), "utf8")) as ChronoDraftIndex;
    const c9 = JSON.parse(fs.readFileSync(path.join(dataDir, "teams/47351.json"), "utf8")) as TeamLoLDossier;
    const geng = JSON.parse(fs.readFileSync(path.join(dataDir, "teams/47558.json"), "utf8")) as TeamLoLDossier;

    const rep = evaluateCompPhysics(
      realIndex,
      c9,
      geng,
      ["Renekton", "Lee Sin", "Pantheon", "Kalista", "Nautilus"],
      ["Gwen", "Sejuani", "Azir", "Jinx", "Rell"],
      3,
      20
    );
    expect(rep.curve.length).toBe(7);
    // Blue early tempo > Red early, while Red late scaling > Blue late!
    expect(rep.curve[0].bluePower).toBeGreaterThan(rep.curve[0].redPower);
    expect(rep.curve[6].redPower).toBeGreaterThan(rep.curve[6].bluePower);
    expect(rep.casterLine.length).toBeGreaterThan(20);

    const riftSim = buildRift5v5Simulation(
      realIndex,
      c9,
      geng,
      { TOP: "Gwen", JGL: "Vi", MID: "Azir", BOT: "Varus", SUP: "Nautilus" },
      { TOP: "Renekton", JGL: "Xin Zhao", MID: "Orianna", BOT: "Ezreal", SUP: "Rell" }
    );
    expect(riftSim.actors.length).toBe(10);
    expect(riftSim.events.length).toBe(4);
    const pos14 = interpolateRiftPos(riftSim.actors[0].path, 14.5);
    expect(pos14[0]).toBeGreaterThan(0);
    expect(pos14[1]).toBeGreaterThan(0);

    const g0 = buildFearlessMetaGraph(realIndex, new Set(), new Set(), [], []);
    expect(g0.nodes.length).toBeGreaterThanOrEqual(20);
    expect(g0.edges.length).toBeGreaterThan(10);
    expect(g0.networkIntegrityPct).toBe(100);
    expect(g0.topKeystoneTarget).not.toBeNull();
    const gBurned = buildFearlessMetaGraph(
      realIndex,
      new Set([g0.topKeystoneTarget!.champion]),
      new Set(),
      [],
      []
    );
    expect(gBurned.networkIntegrityPct).toBeLessThan(100);

    const brilliant = gradeDraftMove({
      stepIdx: 6,
      code: "B1",
      side: "blue",
      action: "pick",
      chosenChampion: "Gwen",
      chosenBo5DeltaPct: 1.4,
      bestChampion: "Gwen",
      bestBo5DeltaPct: 1.4,
      isPoisonPill: true,
      bo5BlueProbAfter: 0.54,
    });
    const blunder = gradeDraftMove({
      stepIdx: 7,
      code: "R1",
      side: "red",
      action: "pick",
      chosenChampion: "Teemo",
      chosenBo5DeltaPct: -1.5,
      bestChampion: "Azir",
      bestBo5DeltaPct: 1.1,
      isPoisonPill: false,
      bo5BlueProbAfter: 0.58,
    });
    expect(brilliant.symbol).toBe("!!");
    expect(blunder.symbol).toBe("??");
  });
});
