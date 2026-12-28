import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  auditProSeriesGame,
  buildForkSnapshot,
  getBurnedBeforeGame,
  getScoresEnteringGame,
  type ProSeriesDataset,
} from "../proSeriesAudit";
import type { ChronoDraftIndex, TeamLoLDossier } from "../../types";

const dataRoot = path.resolve(__dirname, "../../../public/data");

describe("ChronoDraft v3.0 Real Pro 5-Game Fearless Series Audit & Forking", () => {
  const proDataset: ProSeriesDataset = JSON.parse(
    fs.readFileSync(path.join(dataRoot, "pro_series.json"), "utf-8")
  );
  const index: ChronoDraftIndex = JSON.parse(
    fs.readFileSync(path.join(dataRoot, "index.json"), "utf-8")
  );

  it("loads 6 real 5-game pro Hard Fearless series including Cloud9 Kia", () => {
    expect(proDataset.series.length).toBeGreaterThanOrEqual(6);
    expect(proDataset.series.some((s) => s.isCloud9)).toBe(true);
    for (const s of proDataset.series) {
      expect(s.games.length).toBe(5);
      for (const g of s.games) {
        expect(g.steps.length).toBe(20);
      }
    }
  });

  it("accumulates exact Hard Fearless burned champions (0 -> 10 -> 20 -> 30 -> 40) across Games 1..5", () => {
    const c9Series = proDataset.series.find((s) => s.isCloud9)!;
    expect(getBurnedBeforeGame(c9Series, 1).length).toBe(0);
    expect(getBurnedBeforeGame(c9Series, 2).length).toBe(10);
    expect(getBurnedBeforeGame(c9Series, 3).length).toBe(20);
    expect(getBurnedBeforeGame(c9Series, 4).length).toBe(30);
    expect(getBurnedBeforeGame(c9Series, 5).length).toBe(40);
    const scoresG5 = getScoresEnteringGame(c9Series, 5);
    expect(scoresG5.blueScore + scoresG5.redScore).toBe(4);
    expect(scoresG5.blueScore).toBe(2);
    expect(scoresG5.redScore).toBe(2);
  });

  it("audits all 20 turns of a real Game 5 Cloud9 Kia Fearless match and builds an exact counterfactual fork snapshot", () => {
    const c9Series = proDataset.series.find((s) => s.isCloud9)!;
    const g5 = c9Series.games[4];
    const blueTeam: TeamLoLDossier = JSON.parse(
      fs.readFileSync(path.join(dataRoot, "teams", `${g5.blueTeamId}.json`), "utf-8")
    );
    const redTeam: TeamLoLDossier = JSON.parse(
      fs.readFileSync(path.join(dataRoot, "teams", `${g5.redTeamId}.json`), "utf-8")
    );

    const report = auditProSeriesGame(c9Series, 5, blueTeam, redTeam, index);
    expect(report).not.toBeNull();
    expect(report!.moves.length).toBe(20);
    expect(report!.burnedEntering.length).toBe(40);
    expect(report!.blueAccuracyPct).toBeGreaterThanOrEqual(45);
    expect(report!.redAccuracyPct).toBeGreaterThanOrEqual(45);

    const fork = buildForkSnapshot(c9Series, 5, 6);
    expect(fork).not.toBeNull();
    expect(fork!.gameNumber).toBe(5);
    expect(fork!.burnedBeforeGame.length).toBe(40);
    expect(fork!.priorBansBlue.length + fork!.priorBansRed.length).toBe(6);
    expect(fork!.priorPicksBlue.length).toBe(0);
    expect(fork!.nextStepIdx).toBe(6);
  });
});
