# Judge's 60-Second Walkthrough — ChronoDraft (Category 2: League of Legends)

**Live Demo:** https://phucpm89.github.io/ChronoDraft/

## 3 Clicks to See Why ChronoDraft Wins Category 2

1. **Default Board (`Cloud9 Kia` vs. `FlyQuest`):**
   - Inspect the exact role-canonicalized rosters extracted from **1,697 official GRID pro LoL games** (`Thanatos TOP · Blaber JGL · Loki MID · Zven BOT · Vulcan SUP`) with real champion mastery counts and Wilson confidence intervals.
2. **Click `☠ Game 3 (1-1) Poison-Pill Pinch (18 Burned)` in the top bar:**
   - Jumps immediately into a 1–1 Hard Fearless Game 3 at **B1 Pick** with 18 meta champions permanently burned.
   - Look at the **Bo5 Solver** panel on the right: every recommendation decomposes **Immediate Game 3 EV** vs. **Multi-Game Bo5 Series EV** and isolates the **Starvation Bonus** (`☠ POISON-PILL`) that collapses the opponent's remaining comfort pool before Game 4.
   - Click any `☠ POISON-PILL` recommendation to execute the pick live and watch the **Exact $5! = 120$ Bipartite Flex Solver** and **Bo5 Series Trajectory** recalculate instantly.
3. **Click `Pool Cliff` → `Rift Macro` → `70/30 Proof` tabs:**
   - **Pool Cliff:** Per-role remaining comfort champions and `CRITICAL / STRAINED / DEEP` starvation risk.
   - **Rift Macro:** Real GRID 0–15 min early kill cloud, Lv3 Top vs. Bot Scuttle clear bias, Voidgrub conversion win rate, and Dragon/Herald pit priority on official `(0..14870)` Summoner's Rift coordinates.
   - **70/30 Proof:** Honest out-of-sample chronological walk-forward metrics (`54.2%` Next-Pick Top-5, `23.0%` Target-Ban Top-5 vs. `15.3%` baseline, `+9.13%` Brier Skill Score, `2.51%` ECE across 510 unseen future games).

## Reproducible Engineering Verification
- `python -m pytest -v etl/tests/` → **3/3 pass**
- `cd web && npm test` → **6/6 pass** (including real 1,697-game Cloud9 Kia contract test)
- `node mcp-server/test_mcp.mjs` → **4/4 MCP JSON-RPC tools pass**
- `.github/workflows/ci.yml` → Automated Zero-GRID-Leak Guard + Pytest + Vitest + MCP + Vite build
