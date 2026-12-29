import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { solveTwoPlyExpectimax } from "../expectimaxSolver";
import { TOURNAMENT_DRAFT_STEPS } from "../fearlessMdp";
import type { ChronoDraftIndex, TeamLoLDossier } from "../../types";

const dataRoot = path.resolve(__dirname, "../../../public/data");

describe("ChronoDraft v4.0 True 2-Ply Adversarial Expectimax Solver", () => {
  const index: ChronoDraftIndex = JSON.parse(
    fs.readFileSync(path.join(dataRoot, "index.json"), "utf-8")
  );
  const c9Meta = index.teams.find((t) => t.isCloud9) ?? index.teams[0];
  const oppMeta = index.teams.find((t) => !t.isCloud9) ?? index.teams[1];
  const blueTeam: TeamLoLDossier = JSON.parse(
    fs.readFileSync(path.join(dataRoot, "teams", `${c9Meta.teamId}.json`), "utf-8")
  );
  const redTeam: TeamLoLDossier = JSON.parse(
    fs.readFileSync(path.join(dataRoot, "teams", `${oppMeta.teamId}.json`), "utf-8")
  );

  it("evaluates 2-ply opponent reply branches and Minimax floor cleanly at B1", () => {
    const b1Step = TOURNAMENT_DRAFT_STEPS[6]; // B1
    const burned = new Set(["Azir", "Vi", "Renekton", "K'Sante", "Varus", "Alistar", "Rumble", "Sejuani", "Orianna", "Nautilus"]);
    const bans = new Set(["Skarner", "Kalista", "Aurora", "Poppy", "Corki", "Rell"]);

    const recs = solveTwoPlyExpectimax(
      index,
      blueTeam,
      redTeam,
      b1Step,
      2,
      1,
      0,
      [],
      [],
      burned,
      bans
    );

    expect(recs.length).toBeGreaterThan(0);
    for (const r of recs) {
      expect(r.searchDepthPlies).toBe(3);
      expect(r.oppReplyStepCode).toBe("R1");
      expect(r.topReply).not.toBeNull();
      expect(r.topReply!.prob).toBeGreaterThan(0);
      expect(r.topReply!.prob).toBeLessThanOrEqual(1);
      expect(r.bestCounterReply).not.toBeNull();
      expect(r.bestCounterReply!.stepCode).toBe("B2");
      expect(Number.isFinite(r.expectimaxBo5DeltaPct)).toBe(true);
      expect(Number.isFinite(r.worstReplyDeltaPct)).toBe(true);
    }
    // Sorted descending by 2-ply Expectimax Bo5 EV
    for (let i = 1; i < recs.length; i++) {
      expect(recs[i - 1].expectimaxBo5DeltaPct).toBeGreaterThanOrEqual(recs[i].expectimaxBo5DeltaPct);
    }
  });
});
