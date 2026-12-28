import { describe, it, expect } from "vitest";
import { parsePrepBinder, serializePrepBinder } from "../prepBinder";

describe("ChronoDraft v7 — Bo5 Prep Binder JSON persistence", () => {
  it("round-trips a complete Fearless Bo5 draft state and coach notes cleanly", () => {
    const raw = serializePrepBinder({
      blueTeamId: "47351",
      redTeamId: "47370",
      gameNumber: 5,
      burnedChamps: ["Renekton", "Sejuani", "Azir", "Jhin", "Nautilus"],
      blueBans: ["Vi", "Rumble", "Orianna"],
      redBans: ["Gnar", "Poppy", "K'Sante"],
      bluePicks: ["Ambessa", "Skarner"],
      redPicks: ["Aatrox", "Xin Zhao"],
      coachNotes: "Ban Renekton early — drops enemy G2-G5 WR by 12%.",
    });

    const parsed = parsePrepBinder(raw);
    expect(parsed).not.toBeNull();
    expect(parsed?.schema).toBe("chronodraft-prep-binder-v1");
    expect(parsed?.gameNumber).toBe(5);
    expect(parsed?.burnedChamps).toHaveLength(5);
    expect(parsed?.coachNotes).toContain("Ban Renekton");
  });

  it("rejects malformed or wrong-schema payloads safely", () => {
    expect(parsePrepBinder("{not-json")).toBeNull();
    expect(parsePrepBinder(JSON.stringify({ schema: "unknown" }))).toBeNull();
  });
});
