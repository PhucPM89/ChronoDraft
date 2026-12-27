# ChronoDraft — Multi-Game Bo5 Hard Fearless Markov Solver & GRID LoL Draft War Room

> **Category 2 Submission — Cloud9 × JetBrains: Sky's The Limit Hackathon 2026**
> **Live App:** https://phucpm89.github.io/ChronoDraft/
> **Slogan:** *Don't Win Game 1 and Lose the Bo5. Solve the Entire Hard Fearless Series Before Pick 1.*

---

## Why Every Single-Game Draft Advisor Fails in 2026 Hard Fearless Bo5

Under Riot's **Hard Fearless Draft** rules, every champion picked by *either* team in Game $g$ is permanently burned for the remainder of the Best-of-5 series (up to **40 burned champions** by Game 5). Existing draft tools treat each game independently — recommending greedy Game-1 picks while remaining blind to **Pool-Collapse Cliffs** in Games 3–5.

**ChronoDraft** models the entire Best-of-5 series as a **Backward-Induction Markov Decision Process** over $V(g, s_B, s_R, \mathcal{B})$ backed by **1,697 official GRID pro LoL games (728 series, 41 pro teams including 142 Cloud9 Kia games, 150 champions, 1,645 synergies, and 744 lane-exact counters)**:

1. **Exact Bo5 Backward-Induction Markov Value $V(g, s_B, s_R, \mathcal{B})$ (`web/src/utils/fearlessMdp.ts`):**
   Computes both immediate Game-$g$ win probability and full Best-of-5 series win probability across Games $g \dots 5$, modeling player-specific comfort decay as top champions are burned.
2. **☠ Poison-Pill Pool-Collapse Pinch Detector:**
   Separates immediate Game-$g$ EV ($\Delta P_{\text{game}}$) from Multi-Game Series EV ($\Delta P_{\text{Bo5}}$). Automatically flags **☠ POISON-PILL** picks/bans whose true hidden value comes from pushing an opponent's narrow role pool into **CRITICAL** starvation before Game 4.
3. **Exact $5! = 120$ Bipartite Flex-Role Disambiguation (`web/src/utils/flexSolver.ts`):**
   Resolves ambiguous flex picks (e.g., Yone, Aurora, Corki, Poppy) in `<0.1 ms` by fusing GRID global champion-role distributions with each team's player-specific champion mastery and reporting Shannon flex ambiguity in bits.
4. **Real GRID 0–15 Min Summoner's Rift Macro DNA (`web/src/components/RiftMacroCanvas.tsx`):**
   Overlays verified official GRID `(0..14870)` early kill coordinates, Level-3 Top vs. Bot Scuttle pathing bias, Voidgrub conversion win rates, Herald/Dragon pit priority, and First Blood / First Tower rates per team.
5. **Self-Consistent 2-Pass EM Role Canonicalizer (`etl/extract_lol.py`):**
   Corrects non-uniform GRID roster ordering across all 1,697 games via 2-pass EM + exact $5! = 120$ bipartite assignment (verified exact Cloud9 Kia roster: `Thanatos TOP · Blaber JGL · Loki MID · Zven BOT · Vulcan SUP`), and deduplicates 2026 GRID `slay*Drake` / `slayDragon` double-events.
6. **JetBrains IDE & MCP Server Integration (`mcp-server/server.mjs`):**
   Runnable stdio JSON-RPC 2.0 MCP server exposing 4 live tools (`list_lol_teams_and_backtest`, `scout_lol_team`, `audit_fearless_pool_collapse`, `query_champion_counters`) for JetBrains AI Assistant & Junie, plus `qodana.yaml`, `.junie/guidelines.md`, and `.idea/runConfigurations/`.

---

## Verified Strict 70/30 Chronological Expanding Walk-Forward Backtest

Evaluated out-of-sample in `benchmarks/walkforward_lol.json` (zero future leakage — strictly predicts game $t$ from games $< t$):

| Metric | ChronoDraft Model | Baseline | Sample Size |
| :--- | :---: | :---: | :---: |
| **Next-Pick Top-5 Accuracy** | **54.24%** | 51.12% (role meta) | 5,100 unseen role slots |
| **Target-Ban Top-5 Accuracy** | **22.99%** | 15.33% (global meta, **+50% rel. lift**) | 5,093 unseen bans |
| **Draft Outcome Brier Score** | **0.22638** | 0.24912 (naive side prior) | 510 unseen future games |
| **Brier Skill Score (BSS)** | **+9.13%** | 0.00% | 510 unseen future games |
| **Expected Calibration Error (ECE)** | **2.51%** | — | 510 unseen future games |

---

## Quickstart & Verification

```bash
# 1. Python ETL unit tests (role canonicalizer, Wilson CI, pool-cliff math)
python -m pytest -v etl/tests/

# 2. Frontend Markov / Flex-Role / Real-GRID contract tests + production build
cd web && npm ci && npm test && npm run build

# 3. JetBrains MCP Server JSON-RPC 2.0 integration test
node mcp-server/test_mcp.mjs

# 4. (Optional) Re-run parallel 8-worker ETL from external GRID starter pack
STL_DATA_DIR="D:\Hackathon-Cloud9-Data\grid-starter" python -m etl.extract_lol
```

## GRID License & Compliance
- **Zero raw GRID files** (`.zst`, `.jsonl`, `meta/*.csv`) are committed to this repository (enforced by CI Zero-GRID-Leak Guard in `.github/workflows/ci.yml`).
- Only aggregated statistical dossiers and macro coordinate summaries live under `web/public/data/`.
- Licensed under the MIT License (`LICENSE`).
