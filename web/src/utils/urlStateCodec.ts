import type { Bo5PrepBinderPayload } from "./prepBinder";

/**
 * Zero-Backend Shareable Stage Link Codec (#cd=...).
 * Encodes complete Bo5 Hard Fearless draft state into a compact URL hash so Cloud9 coaches
 * can share live draft boards across Slack/Discord with zero server infrastructure.
 */
export function encodeDraftToHash(payload: Omit<Bo5PrepBinderPayload, "schema" | "exportedAt">): string {
  const compact = {
    b: payload.blueTeamId,
    r: payload.redTeamId,
    g: payload.gameNumber,
    x: payload.burnedChamps,
    bb: payload.blueBans,
    rb: payload.redBans,
    bp: payload.bluePicks,
    rp: payload.redPicks,
    n: payload.coachNotes,
  };
  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const b64 = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `#cd=${b64}`;
}

export function decodeDraftFromHash(hash: string): Omit<Bo5PrepBinderPayload, "schema" | "exportedAt"> | null {
  if (!hash || !hash.startsWith("#cd=")) return null;
  try {
    const raw = hash.slice(4).replace(/-/g, "+").replace(/_/g, "/");
    const pad = raw.length % 4 === 0 ? "" : "=".repeat(4 - (raw.length % 4));
    const bin = atob(raw + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const obj = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    if (typeof obj.b !== "string" || typeof obj.r !== "string") return null;
    return {
      blueTeamId: obj.b,
      redTeamId: obj.r,
      gameNumber: typeof obj.g === "number" ? Math.max(1, Math.min(5, obj.g)) : 1,
      burnedChamps: Array.isArray(obj.x) ? obj.x.filter((v): v is string => typeof v === "string") : [],
      blueBans: Array.isArray(obj.bb) ? obj.bb.filter((v): v is string => typeof v === "string") : [],
      redBans: Array.isArray(obj.rb) ? obj.rb.filter((v): v is string => typeof v === "string") : [],
      bluePicks: Array.isArray(obj.bp) ? obj.bp.filter((v): v is string => typeof v === "string") : [],
      redPicks: Array.isArray(obj.rp) ? obj.rp.filter((v): v is string => typeof v === "string") : [],
      coachNotes: typeof obj.n === "string" ? obj.n : "",
    };
  } catch {
    return null;
  }
}
