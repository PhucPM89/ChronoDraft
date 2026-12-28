import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { computeFiedlerLambda2, findSpectralChokepointCut } from "../spectralCut";
import type { ChronoDraftIndex, TeamLoLDossier } from "../../types";

describe("ChronoDraft v9.0 — Spectral Graph-Laplacian Min-Cut Surgery (Fiedler lambda_2)", () => {
  it("computes exact Fiedler eigenvalue lambda_2 = n on complete graph K_n and 0 on disconnected graph", () => {
    // K_4 complete unweighted graph has exact Laplacian eigenvalues [0, 4, 4, 4]
    const k4 = [
      [0, 1, 1, 1],
      [1, 0, 1, 1],
      [1, 1, 0, 1],
      [1, 1, 1, 0],
    ];
    expect(computeFiedlerLambda2(k4)).toBeCloseTo(4.0, 3);

    // Two disconnected edges (0-1) and (2-3) have algebraic connectivity = 0
    const disc = [
      [0, 1, 0, 0],
      [1, 0, 0, 0],
      [0, 0, 0, 1],
      [0, 0, 1, 0],
    ];
    expect(computeFiedlerLambda2(disc)).toBeCloseTo(0.0, 4);
  });

  it("finds the exact 2-champion chokepoint cut reducing synergy cohesion on real Gen.G GRID dossier", () => {
    const dataDir = path.resolve(__dirname, "../../../public/data");
    const index = JSON.parse(fs.readFileSync(path.join(dataDir, "index.json"), "utf8")) as ChronoDraftIndex;
    const geng = JSON.parse(fs.readFileSync(path.join(dataDir, "teams/47370.json"), "utf8")) as TeamLoLDossier;

    const cut = findSpectralChokepointCut(index, geng, new Set());
    expect(cut.nodeCount).toBeGreaterThanOrEqual(6);
    expect(cut.cutPair).toHaveLength(2);
    expect(cut.lambda2After).toBeLessThanOrEqual(cut.lambda2Before);
    expect(cut.shatterPct).toBeGreaterThan(0);
    expect(cut.elapsedMs).toBeLessThan(100);
  });
});

  it("matches analytical Fiedler eigenvalue lambda_2 = 2 - sqrt(2) on 4-node path graph P_4", () => {
    const p4 = [
      [0, 1, 0, 0],
      [1, 0, 1, 0],
      [0, 1, 0, 1],
      [0, 0, 1, 0],
    ];
    expect(computeFiedlerLambda2(p4)).toBeCloseTo(2 - Math.SQRT2, 3);
  });

  it("satisfies zero-eigenvalue connectivity collapse on isolated star removal", () => {
    // Star graph S_5: removing center hub collapses connectivity completely to 0
    const starAfterHubCut = [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ];
    expect(computeFiedlerLambda2(starAfterHubCut)).toBe(0);
  });

  it("computes valid 2-ban Spectral Laplacian Chokepoint on real Cloud9 Kia dossier under Fearless burns", () => {
    const dataDir = path.resolve(__dirname, "../../../public/data");
    const index = JSON.parse(fs.readFileSync(path.join(dataDir, "index.json"), "utf8")) as ChronoDraftIndex;
    const c9 = JSON.parse(fs.readFileSync(path.join(dataDir, "teams/47351.json"), "utf8")) as TeamLoLDossier;
    const burned = new Set(["Renekton", "Gnar", "Corki", "Ezreal", "Orianna"]);
    const cut = findSpectralChokepointCut(index, c9, burned);
    expect(cut.cutPair).toHaveLength(2);
    expect(burned.has(cut.cutPair[0]!)).toBe(false);
    expect(burned.has(cut.cutPair[1]!)).toBe(false);
    expect(cut.lambda2After).toBeLessThanOrEqual(cut.lambda2Before + 1e-6);
  });
