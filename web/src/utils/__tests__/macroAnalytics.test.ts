import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type { TeamLoLDossier } from "../../types";
import {
  classifyRiftZone,
  computeHeadToHeadMacro,
  computeMacroHotspots,
} from "../macroAnalytics";

const makeTeam = (name: string, kills: [number, number, number, number][]): TeamLoLDossier => ({
  teamId: name.toLowerCase(),
  name,
  isCloud9: name === "Cloud9 Kia",
  games: 50,
  wins: 31,
  winRate: 0.62,
  winCI: [0.48, 0.74],
  blueWinRate: 0.65,
  redWinRate: 0.58,
  g35Games: 12,
  g35WinRate: 0.58,
  patches: ["15.16"],
  roster: {} as TeamLoLDossier["roster"],
  topBansByTeam: [],
  topBansAgainstTeam: [],
  macro: {
    topPathShare: 0.58,
    botPathShare: 0.42,
    firstBloodRate: 0.6,
    firstTowerRate: 0.64,
    avgGrubsPerGame: 2.1,
    grubWinRate: 0.72,
    avgDragonsPerGame: 1.9,
    heraldRate: 0.62,
    earlyKills: kills,
  },
});

describe("ChronoDraft v2.0 Real GRID Macro Analytics", () => {
  it("classifies real GRID Summoner's Rift coordinates into canonical macro zones", () => {
    expect(classifyRiftZone(5007, 10471)).toBe("Top River / Grub Pit");
    expect(classifyRiftZone(9866, 4414)).toBe("Bot River / Drake Pit");
    expect(classifyRiftZone(7400, 7400)).toBe("Mid Lane");
    expect(classifyRiftZone(1500, 12500)).toBe("Top Lane");
    expect(classifyRiftZone(13200, 1800)).toBe("Bot Lane");
  });

  it("enforces honest small-sample abstention when fewer than 8 real kills match the filter", () => {
    const sparse = makeTeam("Sparse", [
      [5007, 10471, 1, 6.2],
      [5100, 10200, 0, 7.1],
    ]);
    const rep = computeMacroHotspots(sparse, 0, 15, "all");
    expect(rep.totalKills).toBe(2);
    expect(rep.lowSample).toBe(true);
  });

  it("filters by minute phase and Blue/Red side and surfaces top danger hotspots with exact k/n", () => {
    const kills: [number, number, number, number][] = [
      ...Array.from({ length: 10 }, (_, i): [number, number, number, number] => [5000 + i * 20, 10400, 1, 6.5]),
      ...Array.from({ length: 4 }, (_, i): [number, number, number, number] => [9850, 4400 + i * 20, 0, 8.2]),
    ];
    const team = makeTeam("Gen.G Esports", kills);
    const allRep = computeMacroHotspots(team, 6, 10, "all");
    expect(allRep.lowSample).toBe(false);
    expect(allRep.hotspots[0].zone).toBe("Top River / Grub Pit");
    expect(allRep.hotspots[0].count).toBe(10);
    expect(allRep.hotspots[0].total).toBe(14);

    const redOnly = computeMacroHotspots(team, 6, 10, "red");
    expect(redOnly.totalKills).toBe(4);
    expect(redOnly.lowSample).toBe(true);
  });

  it("builds head-to-head macro comparison rows and grounded counter-macro calls", () => {
    const kills: [number, number, number, number][] = Array.from(
      { length: 12 },
      (): [number, number, number, number] => [5010, 10450, 1, 6.8]
    );
    const blue = makeTeam("Cloud9 Kia", kills);
    const red = makeTeam("Gen.G Esports", kills);
    const h2h = computeHeadToHeadMacro(blue, red);
    expect(h2h.rows.length).toBe(5);
    expect(h2h.calls.length).toBeGreaterThanOrEqual(2);
    expect(h2h.calls[0].evidence).toContain("12/12");
  });

  it("verifies real GRID v14/v15 -60s/-30s/-15s Objective Windows & Cross-Map Trade DNA across all 41 teams", () => {
    const teamDir = path.resolve(__dirname, "../../../public/data/teams");
    const files = fs.readdirSync(teamDir).filter((f) => f.endsWith(".json"));
    expect(files.length).toBe(41);
    let withObjWin = 0;
    let withTrade = 0;
    for (const f of files) {
      const doc = JSON.parse(fs.readFileSync(path.join(teamDir, f), "utf-8")) as TeamLoLDossier;
      if (doc.objectiveWindows && doc.objectiveWindows.dragon) {
        withObjWin++;
        const dr = doc.objectiveWindows.dragon;
        expect(dr.takes).toBeLessThanOrEqual(dr.contests);
        expect(dr.secureRate).toBeGreaterThanOrEqual(0);
        expect(dr.secureRate).toBeLessThanOrEqual(1);
        expect(dr.avgPit15s).toBeGreaterThanOrEqual(0);
      }
      if (doc.objectiveTradeDna && doc.objectiveTradeDna.totalConceded > 0) {
        withTrade++;
        expect(doc.objectiveTradeDna.overallTradeRate).toBeGreaterThanOrEqual(0);
        expect(doc.objectiveTradeDna.overallTradeRate).toBeLessThanOrEqual(1);
      }
    }
    expect(withObjWin).toBe(41);
    expect(withTrade).toBe(41);
  });
});
