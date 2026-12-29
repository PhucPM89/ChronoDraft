import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const child = spawn(process.execPath, [path.join(__dirname, "server.mjs")], { stdio: ["pipe", "pipe", "inherit"] });
const pending = new Map();
let buf = "";

child.stdout.on("data", (chunk) => {
  buf += chunk.toString();
  let idx;
  while ((idx = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, idx).trim();
    buf = buf.slice(idx + 1);
    if (!line) continue;
    const msg = JSON.parse(line);
    if (msg.id !== undefined && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  }
});

function rpc(id, method, params = {}) {
  return new Promise((resolve) => {
    pending.set(id, resolve);
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
}

(async () => {
  const init = await rpc(1, "initialize");
  assert.equal(init.result.serverInfo.name, "chronodraft-mcp");
  const tools = await rpc(2, "tools/list");
  assert.equal(tools.result.tools.length, 5);

  const bench = await rpc(3, "tools/call", { name: "list_lol_teams_and_backtest" });
  const bJson = JSON.parse(bench.result.content[0].text);
  assert.ok(bJson.corpus.gamesCount > 1500);

  const c9 = await rpc(4, "tools/call", { name: "scout_lol_team", arguments: { team: "Cloud9" } });
  const c9Json = JSON.parse(c9.result.content[0].text);
  assert.ok(c9Json.team.toLowerCase().includes("cloud9"));

  const audit = await rpc(5, "tools/call", {
    name: "audit_fearless_pool_collapse",
    arguments: { team: "Cloud9", burnedChampions: ["Skarner", "Vi", "K'Sante", "Rumble"] },
  });
  const aJson = JSON.parse(audit.result.content[0].text);
  assert.equal(aJson.burnedCount, 4);

  const obj = await rpc(6, "tools/call", {
    name: "audit_objective_setup_and_trades",
    arguments: { team: "Gen.G" },
  });
  const oJson = JSON.parse(obj.result.content[0].text);
  assert.ok(oJson.objectiveWindows.dragon.contests > 100);
  assert.ok(oJson.objectiveTradeDna.totalConceded > 50);

  console.log("CHRONODRAFT_MCP_OK", {
    tools: tools.result.tools.length,
    games: bJson.corpus.gamesCount,
    pickTop5: bJson.walkforward.pickTop5Accuracy,
    brier: bJson.walkforward.draftWinBrier,
    bssPct: bJson.walkforward.brierSkillScorePct,
    gengDragons: oJson.objectiveWindows.dragon.contests,
  });
  child.kill();
})().catch((e) => {
  console.error(e);
  child.kill();
  process.exit(1);
});
