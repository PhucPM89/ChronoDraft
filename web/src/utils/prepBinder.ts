/**
 * Bo5 Prep Binder persistence & JSON export/import.
 * Eliminates pre-match spreadsheet chaos by saving complete Fearless Draft states,
 * burned pools, team matchups, and coaching notes into portable JSON files.
 */

export interface Bo5PrepBinderPayload {
  schema: "chronodraft-prep-binder-v1";
  exportedAt: string;
  blueTeamId: string;
  redTeamId: string;
  gameNumber: number;
  burnedChamps: string[];
  blueBans: string[];
  redBans: string[];
  bluePicks: string[];
  redPicks: string[];
  coachNotes: string;
}

const STORAGE_KEY = "chronodraft_prep_binder_v1";

export function serializePrepBinder(
  data: Omit<Bo5PrepBinderPayload, "schema" | "exportedAt">
): string {
  const payload: Bo5PrepBinderPayload = {
    schema: "chronodraft-prep-binder-v1",
    exportedAt: new Date().toISOString(),
    ...data,
  };
  return JSON.stringify(payload, null, 2);
}

export function parsePrepBinder(raw: string): Bo5PrepBinderPayload | null {
  try {
    const obj = JSON.parse(raw) as Partial<Bo5PrepBinderPayload>;
    if (obj.schema !== "chronodraft-prep-binder-v1") return null;
    if (typeof obj.blueTeamId !== "string" || typeof obj.redTeamId !== "string") return null;
    if (!Array.isArray(obj.burnedChamps) || !Array.isArray(obj.bluePicks) || !Array.isArray(obj.redPicks)) {
      return null;
    }
    return {
      schema: "chronodraft-prep-binder-v1",
      exportedAt: typeof obj.exportedAt === "string" ? obj.exportedAt : new Date().toISOString(),
      blueTeamId: obj.blueTeamId,
      redTeamId: obj.redTeamId,
      gameNumber: typeof obj.gameNumber === "number" ? Math.max(1, Math.min(5, obj.gameNumber)) : 1,
      burnedChamps: obj.burnedChamps.filter((c): c is string => typeof c === "string"),
      blueBans: Array.isArray(obj.blueBans) ? obj.blueBans.filter((c): c is string => typeof c === "string") : [],
      redBans: Array.isArray(obj.redBans) ? obj.redBans.filter((c): c is string => typeof c === "string") : [],
      bluePicks: obj.bluePicks.filter((c): c is string => typeof c === "string"),
      redPicks: obj.redPicks.filter((c): c is string => typeof c === "string"),
      coachNotes: typeof obj.coachNotes === "string" ? obj.coachNotes : "",
    };
  } catch {
    return null;
  }
}

export function saveNotesLocally(matchupKey: string, notes: string): void {
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") as Record<string, string>;
    all[matchupKey] = notes;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore storage quota errors
  }
}

export function loadNotesLocally(matchupKey: string): string {
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") as Record<string, string>;
    return all[matchupKey] || "";
  } catch {
    return "";
  }
}
