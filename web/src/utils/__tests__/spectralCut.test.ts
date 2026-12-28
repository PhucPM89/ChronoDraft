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
