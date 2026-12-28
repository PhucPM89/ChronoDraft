import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { buildCausalDecisionTree, runBo5FearlessMcts } from "../bo5Mcts";
import { buildCoachDigitalTwin } from "../coachTwin";
import { decodeDraftFromHash, encodeDraftToHash } from "../urlStateCodec";
import type { ChronoDraftIndex, TeamLoLDossier } from "../../types";

describe("ChronoDraft v8.0 — Cross-Game Bo5 MCTS, Coach Digital Twin & Zero-Backend Share Codec", () => {
  const dataDir = path.resolve(__dirname, "../../../public/data");
  const index = JSON.parse(fs.readFileSync(path.join(dataDir, "index.json"), "utf8")) as ChronoDraftIndex;
  const c9 = JSON.parse(fs.readFileSync(path.join(dataDir, "teams/47351.json"), "utf8")) as TeamLoLDossier;
  const geng = JSON.parse(fs.readFileSync(path.join(dataDir, "teams/47370.json"), "utf8")) as TeamLoLDossier;

  it("completes 1,200 cross-game Hard Fearless UCB1 MCTS rollouts with exact visit conservation", () => {
    const rep = runBo5FearlessMcts({
      index,
      blueTeam: c9,
      redTeam: geng,
      gameNumber: 2,
      blueScore: 1,
      redScore: 0,
      burnedChamps: ["Renekton", "Sejuani", "Azir", "Jhin", "Nautilus", "Gnar", "Vi", "Orianna", "Ezreal", "Rell"],
      blueBans: [],
      redBans: [],
      bluePicks: [],
      redPicks: [],
      actingSide: "blue",
      action: "ban",
      rollouts: 1200,
    });

    expect(rep.rollouts).toBe(1200);
    expect(rep.branches.length).toBeGreaterThanOrEqual(4);
    const totalVisits = rep.branches.reduce((s, b) => s + b.visits, 0);
    expect(totalVisits).toBe(1200);
    expect(rep.branches[0].bo5WinProbPct).toBeGreaterThan(0);
    expect(rep.branches[0].bo5WinProbPct).toBeLessThanOrEqual(100);
  });

  it("reverse-engineers an Opponent Coach Digital Twin and improves simulated 100-series Bo5 WR with Kryptonite bans", () => {
    const twin = buildCoachDigitalTwin(c9, geng);
    expect(twin.kryptoniteBans.length).toBeGreaterThanOrEqual(2);
    expect(twin.sim100SeriesWinRatePct).toBeGreaterThanOrEqual(twin.sim100BaselineWinRatePct);
  });

  it("round-trips a full 40-burned Game 5 Hard Fearless board through compact URL hash compression", () => {
    const hash = encodeDraftToHash({
      blueTeamId: "47351",
      redTeamId: "47370",
      gameNumber: 5,
      burnedChamps: Array.from({ length: 40 }, (_, i) => `Champ${i}`),
      blueBans: ["Camille", "Ashe", "Lucian"],
      redBans: ["Gnar", "Corki", "Sylas"],
      bluePicks: ["Ambessa", "Skarner"],
      redPicks: ["Aatrox", "Xin Zhao"],
      coachNotes: "Game 5 MCTS Kryptonite line",
    });
    expect(hash.startsWith("#cd=")).toBe(true);
    const decoded = decodeDraftFromHash(hash);
    expect(decoded).not.toBeNull();
    expect(decoded?.gameNumber).toBe(5);
    expect(decoded?.burnedChamps).toHaveLength(40);
    expect(decoded?.coachNotes).toBe("Game 5 MCTS Kryptonite line");
  });
});

describe("ChronoDraft v10.0 — 3-Tier Adversarial Causal Decision Tree", () => {
  const dataDir = path.resolve(__dirname, "../../../public/data");
  const index = JSON.parse(fs.readFileSync(path.join(dataDir, "index.json"), "utf8")) as ChronoDraftIndex;
  const c9 = JSON.parse(fs.readFileSync(path.join(dataDir, "teams/47351.json"), "utf8")) as TeamLoLDossier;
  const geng = JSON.parse(fs.readFileSync(path.join(dataDir, "teams/47370.json"), "utf8")) as TeamLoLDossier;

  it("produces probability-normalized 3-tier causal reply branches without colliding with our root move", () => {
    const rep = runBo5FearlessMcts({
      index,
      blueTeam: c9,
      redTeam: geng,
      gameNumber: 1,
      blueScore: 0,
      redScore: 0,
      burnedChamps: [],
      blueBans: [],
      redBans: [],
      bluePicks: [],
      redPicks: [],
      actingSide: "blue",
      action: "ban",
      rollouts: 600,
    });
    const tree = buildCausalDecisionTree(rep, geng, new Set());
    expect(tree).toHaveLength(2);
    for (const br of tree) {
      expect(br.enemyReplies).toHaveLength(2);
      expect(br.enemyReplies.some((r) => r.champion === br.ourMove)).toBe(false);
      const sumProb = br.enemyReplies.reduce((s, r) => s + r.probPct, 0);
      expect(sumProb).toBeGreaterThanOrEqual(98);
      expect(sumProb).toBeLessThanOrEqual(102);
    }
  });
});
