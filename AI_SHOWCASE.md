# AI-Assisted Engineering & JetBrains Workflow Showcase — ChronoDraft

ChronoDraft was engineered with a **Shift-Left** verification workflow inside the JetBrains ecosystem (`WebStorm`, `PyCharm`, `Junie`, `Qodana`, and `JetBrains AI Assistant MCP`).

## Shift-Left Catch Log (Real Bugs Eliminated Before Production)
1. **Non-Uniform GRID Roster Ordering Catch:**
   - *Discovery:* Auditing `web/public/data/teams/47351.json` immediately after initial ETL revealed `meta/rosters.csv` does not guarantee `[TOP, JGL, MID, BOT, SUP]` row order across all tournaments (initially misassigning Vulcan/Blaber/Thanatos).
   - *First-Principles Fix:* Built a **2-Pass EM + Exact $5! = 120$ Bipartite Canonical Role Solver** (`canonicalize_game_rosters` in `etl/extract_lol.py`) backed by Pytest (`test_canonicalize_game_rosters_reorders_shuffled_slots`) and a Vitest real-data contract test (`fearless.test.ts`).
   - *Measurable Impact:* Out-of-sample Next-Pick Top-5 accuracy jumped from `14.6%` → **`54.24%`** on 5,100 unseen role slots.
2. **Pre-Game Draft Event `game_id` Binding Catch:**
   - *Discovery:* Inspecting raw `.jsonl.zst` timestamps showed all 10 `team-banned-character` events occur *before* `series-started-game`, causing naive stateful parsers to drop Game 1 bans (`2,994` vs. `5,093` bans).
   - *Fix:* Extracted exact `ev.seriesStateDelta.games[0].id` per draft event, capturing **99.9%** of tournament bans (`5,093` across 510 unseen games) and lifting Target-Ban Top-5 accuracy to **`22.99%` (+50% relative lift over baseline)**.
3. **2026 GRID Double-Drake Event Deduplication Catch:**
   - *Discovery:* Real-data sanity check caught `5.23` dragons/game for Cloud9 Kia because 2026 GRID feeds emit both `player-completed-slay*Drake` and generic `player-completed-slayDragon` at the identical millisecond.
   - *Fix:* Filtered strictly to elemental `*Drake` + `ElderDragon` events, restoring exact per-team dragon averages.
4. **8-Core Parallel Bytes Pre-Filter ETL Optimization:**
   - Added raw `bytes` token pre-filtering before `json.loads()` plus `ProcessPoolExecutor` across 8 cores, cutting 728-series `.jsonl.zst` extraction time by >6×.

## JetBrains Native Artifacts
- **MCP Server (`mcp-server/server.mjs`):** Exposes 4 JSON-RPC 2.0 tools directly to JetBrains AI Assistant / Junie, tested via `mcp-server/test_mcp.mjs`.
- **Qodana Static Analysis (`qodana.yaml`):** Configured for TypeScript/React code quality inspection.
- **Junie Guidelines (`.junie/guidelines.md`):** Encodes Zero-Raw-Data and Shift-Left verification gates.
- **Run Configurations (`.idea/runConfigurations/`):** One-click IDE launch for ETL, Pytest, Vite Dev Server, and MCP Server.
